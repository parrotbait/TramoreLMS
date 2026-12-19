// Created by Claude driven by Eddie Long on 2026-12-19.
//
// An admin entering a player’s team, against a real database. For a player who
// joined late, or sent their pick some other way. It works after the cut-off and
// after the game, and the standings follow at once.

import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { toGameState } from '@/db/game-state'
import { loadCompetitionRows } from '@/db/load'
import { entries, fixtures, payments, people, picks, teams, weeks } from '@/db/schema'
import { computeStandings } from '@/engine'
import { runTick } from '@/jobs/tick'

import { createTestDatabase } from '../../__tests__/support/database'
import type { TestDatabase } from '../../__tests__/support/database'
import { seedCompetition } from '../../__tests__/support/payments'
import { adminPickChoices, setPickForEntry } from '../picks'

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

// The seeded weeks: Week 1 is Arsenal v Chelsea and Everton v Fulham on 21 Nov.
// Week 2 is Arsenal v Everton and Chelsea v Fulham on 28 Nov.
const WEEK_ONE_CUTOFF = new Date('2026-11-21T14:00:00Z')
const WEEK_TWO_CUTOFF = new Date('2026-11-28T14:00:00Z')
/** After Week 1’s games, before Week 2’s cut-off. */
const AFTER_WEEK_ONE = new Date('2026-11-22T12:00:00Z')

async function seed() {
    const competitionId = await seedCompetition(database.db, {
        weekOneCutoff: WEEK_ONE_CUTOFF,
        weekTwoCutoff: WEEK_TWO_CUTOFF,
    })
    // Arsenal beat Chelsea. Everton and Fulham draw.
    const teamRows = await database.db.select().from(teams).where(eq(teams.competitionId, competitionId))
    const teamId = (name: string) => {
        return teamRows.find((team) => {
            return team.fullName === name
        })?.id ?? ''
    }
    const weekOne = await weekId(competitionId, 1)
    await database.db.update(fixtures).set({ state: 'finished', homeGoals: 2, awayGoals: 0 })
        .where(and(eq(fixtures.weekId, weekOne), eq(fixtures.homeTeamId, teamId('Arsenal'))))
    await database.db.update(fixtures).set({ state: 'finished', homeGoals: 1, awayGoals: 1 })
        .where(and(eq(fixtures.weekId, weekOne), eq(fixtures.homeTeamId, teamId('Everton'))))

    return { competitionId, teamId }
}

async function paidEntry(competitionId: string, name: string, status: 'active' | 'pending' = 'active') {
    return database.db.transaction(async (tx) => {
        const [person] = await tx.insert(people).values({ email: `${name.toLowerCase()}@example.ie` }).returning()
        const [entry] = await tx.insert(entries).values({
            competitionId,
            personId: person?.id ?? '',
            displayName: name,
            displayNameKey: name.toLowerCase(),
            status,
            holdExpiresAt: status === 'pending' ? new Date(AFTER_WEEK_ONE.getTime() + 60 * 60 * 1000) : null,
        }).returning()
        if (status === 'active') {
            await tx.insert(payments).values({
                entryId: entry?.id ?? '',
                kind: 'entry',
                method: 'cash',
                status: 'paid',
                amountCents: 1000,
            })
        }

        return entry?.id ?? ''
    })
}

async function weekId(competitionId: string, number: number) {
    const [week] = await database.db.select().from(weeks)
        .where(and(eq(weeks.competitionId, competitionId), eq(weeks.number, number)))
    return week?.id ?? ''
}

async function outcomeOf(competitionId: string, entryId: string, week: number) {
    const rows = await loadCompetitionRows(database.db, competitionId)
    const standing = computeStandings(toGameState(rows), AFTER_WEEK_ONE).entries.get(entryId)
    return standing?.weeks.find((entryWeek) => {
        return entryWeek.week === week
    })
}

async function pickOf(entryId: string, competitionId: string, week: number) {
    const [pick] = await database.db.select().from(picks)
        .where(and(eq(picks.entryId, entryId), eq(picks.weekId, await weekId(competitionId, week))))
    return pick
}

describe('setPickForEntry', () => {
    it('enters a team for a game that has already finished, and the result counts at once', async () => {
        const { competitionId, teamId } = await seed()
        const late = await paidEntry(competitionId, 'Late')

        const result = await setPickForEntry(database.db, {
            entryId: late,
            weekId: await weekId(competitionId, 1),
            teamId: teamId('Arsenal'),
            now: AFTER_WEEK_ONE,
        })

        expect(result).toEqual({ kind: 'set', weekNumber: 1, before: null, after: 'Arsenal' })
        expect(await outcomeOf(competitionId, late, 1)).toMatchObject({ outcome: 'through', reason: 'win' })
    })

    it('puts a player out when the team they sent did not win', async () => {
        const { competitionId, teamId } = await seed()
        const late = await paidEntry(competitionId, 'Late')

        await setPickForEntry(database.db, {
            entryId: late,
            weekId: await weekId(competitionId, 1),
            teamId: teamId('Everton'),
            now: AFTER_WEEK_ONE,
        })

        expect(await outcomeOf(competitionId, late, 1)).toMatchObject({ outcome: 'out', reason: 'draw' })
    })

    it('replaces an auto-pick, and the tick leaves the new team alone', async () => {
        const { competitionId, teamId } = await seed()
        const late = await paidEntry(competitionId, 'Late')
        await runTick(database.db, AFTER_WEEK_ONE, null)
        expect(await pickOf(late, competitionId, 1)).toMatchObject({ source: 'auto' })

        const result = await setPickForEntry(database.db, {
            entryId: late,
            weekId: await weekId(competitionId, 1),
            teamId: teamId('Chelsea'),
            now: AFTER_WEEK_ONE,
        })
        await runTick(database.db, new Date(AFTER_WEEK_ONE.getTime() + 60 * 60 * 1000), null)

        expect(result).toMatchObject({ kind: 'set', before: 'Arsenal', after: 'Chelsea' })
        expect(await pickOf(late, competitionId, 1)).toMatchObject({ teamId: teamId('Chelsea'), source: 'player' })
    })

    it('refuses a team the player has used in another week', async () => {
        const { competitionId, teamId } = await seed()
        const player = await paidEntry(competitionId, 'Player')
        await setPickForEntry(database.db, {
            entryId: player,
            weekId: await weekId(competitionId, 1),
            teamId: teamId('Arsenal'),
            now: AFTER_WEEK_ONE,
        })

        const result = await setPickForEntry(database.db, {
            entryId: player,
            weekId: await weekId(competitionId, 2),
            teamId: teamId('Arsenal'),
            now: AFTER_WEEK_ONE,
        })

        expect(result).toEqual({ kind: 'notAllowed' })
        expect(await pickOf(player, competitionId, 2)).toBeUndefined()
    })

    it('refuses a team that does not play that week', async () => {
        const { competitionId, teamId } = await seed()
        const player = await paidEntry(competitionId, 'Player')

        const result = await setPickForEntry(database.db, {
            entryId: player,
            weekId: await weekId(competitionId, 1),
            teamId: '00000000-0000-4000-8000-000000000000',
            now: AFTER_WEEK_ONE,
        })

        expect(result).toEqual({ kind: 'notAllowed' })
        expect(teamId('Arsenal')).not.toBe('')
    })

    it('refuses a player who has not paid', async () => {
        const { competitionId, teamId } = await seed()
        const unpaid = await paidEntry(competitionId, 'Unpaid', 'pending')

        const result = await setPickForEntry(database.db, {
            entryId: unpaid,
            weekId: await weekId(competitionId, 1),
            teamId: teamId('Arsenal'),
            now: AFTER_WEEK_ONE,
        })

        expect(result).toEqual({ kind: 'notActive' })
    })
})

describe('adminPickChoices', () => {
    it('lists the week’s teams the player has not used, including games already played', async () => {
        const { competitionId, teamId } = await seed()
        const player = await paidEntry(competitionId, 'Player')
        await setPickForEntry(database.db, {
            entryId: player,
            weekId: await weekId(competitionId, 1),
            teamId: teamId('Arsenal'),
            now: AFTER_WEEK_ONE,
        })
        const state = toGameState(await loadCompetitionRows(database.db, competitionId))

        const weekOne = adminPickChoices(state, AFTER_WEEK_ONE, player, 1).map((team) => {
            return team.fullName
        })
        const weekTwo = adminPickChoices(state, AFTER_WEEK_ONE, player, 2).map((team) => {
            return team.fullName
        })

        expect(weekOne).toEqual(['Arsenal', 'Chelsea', 'Everton', 'Fulham'])
        expect(weekTwo).toEqual(['Chelsea', 'Everton', 'Fulham'])
    })
})
