// Created by Claude driven by Eddie Long on 2026-12-18.
//
// Saves each club’s league position and form for the pick screen. Position comes from
// football-data.org’s table, so a points deduction shows. Form comes from the season’s
// results, which the main feed already gives the tick.

import { inArray, sql } from 'drizzle-orm'

import type { Executor } from '@/db/load'
import { teamStandings } from '@/db/schema'
import type { FeedStanding } from '@/feeds/football-data'
import { formOf } from '@/feeds/form'
import type { FeedMatch } from '@/feeds/types'

interface TeamRow {
    readonly id: string
    readonly fullName: string
}

export interface TeamStandingRow {
    readonly teamId: string
    readonly position: number
    readonly played: number
    readonly points: number
    readonly form: string
    readonly updatedAt: Date
}

/** One row for each of our clubs that is in the feed’s table. Pure, so it is tested. */
export function teamStandingRows(
    teams: readonly TeamRow[],
    matches: readonly FeedMatch[],
    table: readonly FeedStanding[],
    now: Date,
): readonly TeamStandingRow[] {
    const byName = new Map(table.map((row) => {
        return [row.name, row] as const
    }))

    return teams.flatMap((team): TeamStandingRow[] => {
        const standing = byName.get(team.fullName)
        if (standing === undefined) {
            return []
        }

        return [{
            teamId: team.id,
            position: standing.position,
            played: standing.played,
            points: standing.points,
            form: formOf(matches, team.fullName).join(''),
            updatedAt: now,
        }]
    })
}

/** Writes the rows over the old ones. A club missing from the feed keeps its last row. */
export async function saveTeamStandings(tx: Executor, rows: readonly TeamStandingRow[]): Promise<number> {
    if (rows.length === 0) {
        return 0
    }

    await tx.insert(teamStandings)
        .values([...rows])
        .onConflictDoUpdate({
            target: teamStandings.teamId,
            set: {
                position: sql`excluded.position`,
                played: sql`excluded.played`,
                points: sql`excluded.points`,
                form: sql`excluded.form`,
                updatedAt: sql`excluded.updated_at`,
            },
        })

    return rows.length
}

/** The saved rows for some clubs, for the pick screen. */
export async function loadTeamStandings(db: Executor, teamIds: readonly string[]): Promise<readonly TeamStandingRow[]> {
    if (teamIds.length === 0) {
        return []
    }

    return db.select().from(teamStandings).where(inArray(teamStandings.teamId, [...teamIds]))
}
