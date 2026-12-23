// Created by Claude driven by Eddie Long on 2026-12-23.
//
// The team restart rule, against a real database. When every team that plays a
// week is already used, the used list starts again and a player may pick a team
// they used before (rule 2). The table must allow that.

import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { entries, payments, people, picks, teams, weeks } from '@/db/schema'

import { createTestDatabase } from '../../__tests__/support/database'
import type { TestDatabase } from '../../__tests__/support/database'
import { seedCompetition } from '../../__tests__/support/payments'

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

async function paidEntry(competitionId: string): Promise<string> {
    return database.db.transaction(async (tx) => {
        const [person] = await tx.insert(people).values({ email: 'restart@example.ie' }).returning()
        const [entry] = await tx.insert(entries).values({
            competitionId,
            personId: person?.id ?? '',
            displayName: 'Restart',
            displayNameKey: 'restart',
            status: 'active',
        }).returning()
        await tx.insert(payments).values({
            entryId: entry?.id ?? '',
            kind: 'entry',
            method: 'cash',
            status: 'paid',
            amountCents: 1000,
        })

        return entry?.id ?? ''
    })
}

async function weekId(competitionId: string, number: number): Promise<string> {
    const [week] = await database.db.select().from(weeks)
        .where(and(eq(weeks.competitionId, competitionId), eq(weeks.number, number)))
    return week?.id ?? ''
}

describe('the pick table and the restart rule', () => {
    it('lets an entry hold the same team in two different weeks', async () => {
        const competitionId = await seedCompetition(database.db)
        const entryId = await paidEntry(competitionId)
        const [arsenal] = await database.db.select().from(teams)
            .where(and(eq(teams.competitionId, competitionId), eq(teams.fullName, 'Arsenal')))

        await database.db.insert(picks).values({
            entryId,
            weekId: await weekId(competitionId, 1),
            teamId: arsenal?.id ?? '',
            source: 'player',
        })

        await expect(database.db.insert(picks).values({
            entryId,
            weekId: await weekId(competitionId, 2),
            teamId: arsenal?.id ?? '',
            source: 'auto',
        })).resolves.toBeDefined()
    })

    it('still allows only one pick per entry per week', async () => {
        const competitionId = await seedCompetition(database.db)
        const entryId = await paidEntry(competitionId)
        const [arsenal] = await database.db.select().from(teams)
            .where(and(eq(teams.competitionId, competitionId), eq(teams.fullName, 'Arsenal')))
        const [chelsea] = await database.db.select().from(teams)
            .where(and(eq(teams.competitionId, competitionId), eq(teams.fullName, 'Chelsea')))
        const week = await weekId(competitionId, 1)

        await database.db.insert(picks).values({ entryId, weekId: week, teamId: arsenal?.id ?? '', source: 'player' })

        await expect(database.db.insert(picks).values({
            entryId,
            weekId: week,
            teamId: chelsea?.id ?? '',
            source: 'player',
        })).rejects.toThrow()
    })
})
