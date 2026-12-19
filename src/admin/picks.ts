// Created by Claude driven by Eddie Long on 2026-12-19.
//
// An admin entering a player’s team for a week. For a player who joined late, or
// sent their pick some other way. Unlike a player’s own pick it works after the
// cut-off, and after the game. The standings are worked out from the picks every
// time, so the result counts at once and no tick is needed.
//
// Only teams the auto-pick would also accept can be chosen: a team in that week’s
// games that the player has not used. So the tick never replaces it.

import { eq, sql } from 'drizzle-orm'

import type { Database } from '@/db/client'
import { toGameState } from '@/db/game-state'
import { loadCompetitionRows } from '@/db/load'
import { entries, picks } from '@/db/schema'
import { availableTeams, computeStandings, isEligibleForWeek } from '@/engine'
import type { EntryId, GameState, Team } from '@/engine'

/** The teams an admin may set for this player and week. Empty before the week opens. */
export function adminPickChoices(state: GameState, now: Date, entryId: EntryId, weekNumber: number): readonly Team[] {
    const week = state.weeks.find((candidate) => {
        return candidate.number === weekNumber
    })
    if (week === undefined || week.cutoffAt === null) {
        return []
    }

    const standings = computeStandings(state, now)
    if (!isEligibleForWeek(state, standings, entryId, weekNumber)) {
        return []
    }

    // As at the cut-off, the way the auto-pick judges a pick. A game that has kicked off since
    // still counts, because the team was there to pick at the cut-off.
    return availableTeams(state, standings, entryId, weekNumber, week.cutoffAt)
}

export type SetPickResult =
    | { readonly kind: 'set'; readonly weekNumber: number; readonly before: string | null; readonly after: string }
    | { readonly kind: 'noEntry' }
    | { readonly kind: 'notActive' }
    | { readonly kind: 'noWeek' }
    | { readonly kind: 'notAllowed' }

export async function setPickForEntry(db: Database, input: {
    readonly entryId: string
    readonly weekId: string
    readonly teamId: string
    readonly now: Date
}): Promise<SetPickResult> {
    const [entry] = await db.select().from(entries).where(eq(entries.id, input.entryId))
    if (entry === undefined) {
        return { kind: 'noEntry' }
    }

    if (entry.status !== 'active') {
        return { kind: 'notActive' }
    }

    return db.transaction(async (tx) => {
        // The same lock as the tick and a player’s own pick, so none of them cross.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${entry.competitionId}))`)
        const rows = await loadCompetitionRows(tx, entry.competitionId)
        const week = rows.weeks.find((candidate) => {
            return candidate.id === input.weekId
        })
        if (week === undefined) {
            return { kind: 'noWeek' } as const
        }

        const state = toGameState(rows)
        const isAllowed = adminPickChoices(state, input.now, entry.id, week.number).some((team) => {
            return team.id === input.teamId
        })
        if (!isAllowed) {
            return { kind: 'notAllowed' } as const
        }

        const existing = state.picks.find((pick) => {
            return pick.entryId === entry.id && pick.week === week.number
        })
        await tx.insert(picks)
            .values({ entryId: entry.id, weekId: week.id, teamId: input.teamId, source: 'player', updatedAt: input.now })
            .onConflictDoUpdate({
                target: [picks.entryId, picks.weekId],
                set: { teamId: input.teamId, source: 'player', updatedAt: input.now },
            })

        return {
            kind: 'set',
            weekNumber: week.number,
            before: existing === undefined || existing.teamId === null ? null : teamNameOfState(state, existing.teamId),
            after: teamNameOfState(state, input.teamId),
        } as const
    })
}

function teamNameOfState(state: GameState, teamId: string): string {
    return state.teams.find((team) => {
        return team.id === teamId
    })?.fullName ?? teamId
}
