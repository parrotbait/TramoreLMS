// Created by Claude driven by Eddie Long on 2026-12-06.
//
// Removing emails, against a real throwaway database. The point of these tests
// is the other side of it: nobody who still has a reason to be kept is removed.
// A player belongs to the whole site, so an entry in any competition keeps them.

import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { competitions, entries, people, weeks } from '@/db/schema'

import { createTestDatabase } from '../../__tests__/support/database'
import type { TestDatabase } from '../../__tests__/support/database'
import { seedCompetition } from '../../__tests__/support/payments'
import { removeExpiredEmails } from '../retention'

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

const DAY_MS = 24 * 60 * 60 * 1000
const now = new Date('2027-09-01T12:00:00Z')
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS)
const ADMINS = 'boss@example.com'

async function person(email: string, createdDaysAgo: number) {
    const [row] = await database.db.insert(people).values({ email, createdAt: daysAgo(createdDaysAgo) }).returning()
    return row?.id ?? ''
}

async function enter(competitionId: string, personId: string, name: string) {
    await database.db.insert(entries).values({
        competitionId,
        personId,
        displayName: name,
        displayNameKey: name,
        status: 'withdrawn',
    })
}

/** A competition that finished this many days ago, or one still running. */
async function competition(endedDaysAgo: number | null, season: number) {
    const id = await seedCompetition(database.db, { season, status: 'open' })
    if (endedDaysAgo !== null) {
        await database.db.update(competitions).set({ status: 'finished' }).where(eq(competitions.id, id))
        await database.db.update(weeks).set({ settledAt: daysAgo(endedDaysAgo) }).where(eq(weeks.competitionId, id))
    }

    return id
}

async function emailOf(id: string) {
    const [row] = await database.db.select().from(people).where(eq(people.id, id))
    return row?.email ?? ''
}

const isRemoved = (email: string) => {
    return email.endsWith('@removed.invalid')
}

describe('removeExpiredEmails: people who must be kept', () => {
    it('keeps someone who has an entry in a competition that is still going', async () => {
        const running = await competition(null, 2026)
        const ann = await person('ann@example.com', 400)
        await enter(running, ann, 'ann')

        await removeExpiredEmails(database.db, now, ADMINS)

        expect(await emailOf(ann)).toBe('ann@example.com')
    })

    it('keeps someone who played an old competition and has entered a new one, so they can sign in to either', async () => {
        const old = await competition(300, 2025)
        const current = await competition(null, 2026)
        const bob = await person('bob@example.com', 500)
        await enter(old, bob, 'bob')
        await enter(current, bob, 'bob2')

        await removeExpiredEmails(database.db, now, ADMINS)

        expect(await emailOf(bob)).toBe('bob@example.com')
    })

    it('keeps an admin, with or without entries', async () => {
        const boss = await person('boss@example.com', 900)

        await removeExpiredEmails(database.db, now, ADMINS)

        expect(await emailOf(boss)).toBe('boss@example.com')
    })

    it('keeps someone who has only just been added and has not entered yet', async () => {
        const newcomer = await person('new@example.com', 2)

        await removeExpiredEmails(database.db, now, ADMINS)

        expect(await emailOf(newcomer)).toBe('new@example.com')
    })

    it('keeps someone whose last competition ended less than 90 days ago', async () => {
        const recent = await competition(30, 2026)
        const cat = await person('cat@example.com', 400)
        await enter(recent, cat, 'cat')

        await removeExpiredEmails(database.db, now, ADMINS)

        expect(await emailOf(cat)).toBe('cat@example.com')
    })
})

describe('removeExpiredEmails: people who go', () => {
    it('removes someone with no entry anywhere after a week', async () => {
        const orphan = await person('orphan@example.com', 8)

        const removed = await removeExpiredEmails(database.db, now, ADMINS)

        expect(removed).toBe(1)
        expect(isRemoved(await emailOf(orphan))).toBe(true)
    })

    it('removes someone whose only competition ended more than 90 days ago', async () => {
        const old = await competition(120, 2026)
        const dan = await person('dan@example.com', 500)
        await enter(old, dan, 'dan')

        await removeExpiredEmails(database.db, now, ADMINS)

        expect(isRemoved(await emailOf(dan))).toBe(true)
    })
})
