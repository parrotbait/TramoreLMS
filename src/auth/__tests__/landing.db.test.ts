// Created by Claude driven by Eddie Long on 2026-12-06.
//
// Where a signed-in visitor goes from the home page and the sign-in page.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { entries, people } from '@/db/schema'

import { createTestDatabase } from '../../__tests__/support/database'
import type { TestDatabase } from '../../__tests__/support/database'
import { seedCompetition } from '../../__tests__/support/payments'
import { landingPathFor } from '../landing'
import type { CurrentSession } from '../session'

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

async function sessionOf(email: string, isAdmin: boolean, withEntry: boolean): Promise<CurrentSession> {
    const [person] = await database.db.insert(people).values({ email }).returning()
    const personId = person?.id ?? ''
    if (withEntry) {
        const competitionId = await seedCompetition(database.db)
        await database.db.insert(entries).values({
            competitionId,
            personId,
            displayName: 'Ann',
            displayNameKey: 'ann',
            status: 'pending',
            holdExpiresAt: new Date(Date.now() + 60_000),
        })
    }

    return { personId, email, isAdmin }
}

describe('landingPathFor', () => {
    it('sends a player to the pick screen', async () => {
        const session = await sessionOf('ann@example.com', false, true)

        expect(await landingPathFor(session, undefined, database.db)).toBe('/pick')
    })

    it('sends an admin with no entry of their own to the admin area', async () => {
        const session = await sessionOf('boss@example.com', true, false)

        expect(await landingPathFor(session, undefined, database.db)).toBe('/admin')
    })

    it('sends an admin who is also playing to the pick screen', async () => {
        const session = await sessionOf('boss@example.com', true, true)

        expect(await landingPathFor(session, undefined, database.db)).toBe('/pick')
    })

    it('goes where the visitor was heading, if that is a page on this site', async () => {
        const session = await sessionOf('ann@example.com', false, true)

        expect(await landingPathFor(session, '/standings', database.db)).toBe('/standings')
        expect(await landingPathFor(session, '/picks?week=2', database.db)).toBe('/picks?week=2')
    })

    it('ignores a destination that is not on this site', async () => {
        const session = await sessionOf('ann@example.com', false, true)

        expect(await landingPathFor(session, '//evil.example', database.db)).toBe('/pick')
        expect(await landingPathFor(session, 'https://evil.example', database.db)).toBe('/pick')
        expect(await landingPathFor(session, '', database.db)).toBe('/pick')
    })
})
