// Created by Claude driven by Eddie Long on 2026-12-06.
//
// Deleting chosen entries, against a real throwaway database.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { auditLog, entries, payments, people } from '@/db/schema'

import { createTestDatabase } from '../../__tests__/support/database'
import type { TestDatabase } from '../../__tests__/support/database'
import { seedCompetition } from '../../__tests__/support/payments'
import { deleteEntries } from '../delete-entries'

let database: TestDatabase

beforeAll(async () => {
    database = await createTestDatabase()
}, 60_000)

afterAll(async () => {
    await database.close()
})

beforeEach(async () => {
    await database.reset()
})

const ADMIN = 'admin@example.com'

async function enter(competitionId: string, name: string, method: 'stripe' | 'cash', sessionId?: string, email?: string) {
    const [person] = await database.db.insert(people).values({ email: email ?? `${name}@example.com` })
        .onConflictDoUpdate({ target: people.email, set: { deletedAt: null } }).returning()
    return database.db.transaction(async (tx) => {
        const [entry] = await tx.insert(entries).values({
            competitionId,
            personId: person?.id ?? '',
            displayName: name,
            displayNameKey: name,
            status: 'active',
        }).returning()
        await tx.insert(payments).values({
            entryId: entry?.id ?? '',
            kind: 'entry',
            method,
            status: 'paid',
            amountCents: 1000,
            stripeSessionId: sessionId ?? null,
        })

        return entry?.id ?? ''
    })
}

const base = { keepEmails: [ADMIN], manualPaymentsAreTests: false, actorEmail: ADMIN, reason: 'tests' }

async function counts() {
    return {
        people: (await database.db.select().from(people)).length,
        entries: (await database.db.select().from(entries)).length,
        payments: (await database.db.select().from(payments)).length,
    }
}

describe('deleteEntries', () => {
    it('deletes only the chosen entries, with their payments and their people', async () => {
        const id = await seedCompetition(database.db)
        const ann = await enter(id, 'ann', 'stripe', 'cs_test_1')
        await enter(id, 'bob', 'stripe', 'cs_test_2')

        const result = await deleteEntries(database.db, { ...base, entryIds: [ann] })

        expect(result).toEqual({ kind: 'deleted', entries: 1, people: 1 })
        expect(await counts()).toEqual({ people: 1, entries: 1, payments: 1 })
        const [audit] = await database.db.select().from(auditLog)
        expect(audit?.action).toBe('entries.delete')
        expect(JSON.stringify(audit?.before)).toContain('ann')
        expect(JSON.stringify(audit)).not.toContain('ann@example.com')
    })

    it('keeps a person who still has another entry, and keeps an admin', async () => {
        const id = await seedCompetition(database.db)
        const second = await seedCompetition(database.db, { season: 2027 })
        const mine = await enter(id, 'me', 'stripe', 'cs_test_1', ADMIN)
        await enter(second, 'me2', 'stripe', 'cs_test_2', ADMIN)
        const kat = await enter(id, 'kat', 'stripe', 'cs_test_3', 'kat@example.com')
        await enter(second, 'kat2', 'stripe', 'cs_test_4', 'kat@example.com')

        const result = await deleteEntries(database.db, { ...base, entryIds: [mine, kat] })

        expect(result).toEqual({ kind: 'deleted', entries: 2, people: 0 })
        expect((await counts()).people).toBe(2)
    })

    it('stops for a live Stripe payment, names who, and deletes nothing at all', async () => {
        const id = await seedCompetition(database.db)
        const test = await enter(id, 'ann', 'stripe', 'cs_test_1')
        const live = await enter(id, 'bob', 'stripe', 'cs_live_2')

        const options = { ...base, manualPaymentsAreTests: true, entryIds: [test, live] }
        const result = await deleteEntries(database.db, options)

        expect(result).toEqual({ kind: 'liveMoney', names: ['bob'] })
        expect((await counts()).entries).toBe(2)
    })

    it('stops for cash until the admin says they were tests', async () => {
        const id = await seedCompetition(database.db)
        const cash = await enter(id, 'cat', 'cash')

        const refused = await deleteEntries(database.db, { ...base, entryIds: [cash] })
        expect(refused).toEqual({ kind: 'manualMoney', names: ['cat'] })
        expect((await counts()).entries).toBe(1)

        const allowed = await deleteEntries(database.db, { ...base, manualPaymentsAreTests: true, entryIds: [cash] })
        expect(allowed).toMatchObject({ kind: 'deleted', entries: 1 })
    })

    it('does nothing when nothing is chosen', async () => {
        expect(await deleteEntries(database.db, { ...base, entryIds: [] })).toEqual({ kind: 'nothingChosen' })
    })
})
