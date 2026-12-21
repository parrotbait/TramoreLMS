// Created by Claude driven by Eddie Long on 2026-10-31.
//
// Who is in and who is out. Signed-in players only (Decision 19).

import { splitPrize } from '@/engine'
import type { EntryId } from '@/engine'
import { formatEuro } from '@/lib/format'

import { teamNameOf } from './context'
import type { ViewContext } from './context'

export interface StandingRow {
    readonly entryId: EntryId
    readonly name: string
    readonly weeksSurvived: number
}

export interface OutRow {
    readonly entryId: EntryId
    readonly name: string
    readonly week: number
    readonly teamName: string
    readonly crestUrl: string | null
}

export interface StandingsModel {
    readonly lastSettledWeek: number
    readonly stillIn: readonly StandingRow[]
    readonly provisionallyOut: readonly StandingRow[]
    readonly out: readonly OutRow[]
    readonly totalEntries: number
    /** “Before Week 1”, “Week 2 so far” while a week is being played, or “After Week 2”. */
    readonly weekLabel: string
    readonly headline: string
    /** “3 still waiting on their game.” while a week is being played. `null` otherwise. */
    readonly waitingLine: string | null
    /** The rule 6 note, only while everyone still in could yet go out together. `null` otherwise. */
    readonly mayBeOutLine: string | null
    readonly winnerLine: string | null
}

export function buildStandings(context: ViewContext, prizeCents: number): StandingsModel {
    const { standings } = context
    const stillIn: StandingRow[] = []
    const provisionallyOut: StandingRow[] = []
    const out: OutRow[] = []

    for (const standing of standings.entries.values()) {
        const row = {
            entryId: standing.entryId,
            name: context.nameOf(standing.entryId),
            weeksSurvived: standing.weeks.filter((entryWeek) => {
                return entryWeek.outcome === 'through' || entryWeek.reinstated
            }).length,
        }

        switch (standing.status) {
            case 'in':
            case 'winner':
                stillIn.push(row)
                break
            case 'provisionallyOut':
                provisionallyOut.push(row)
                break
            case 'out':
            case 'withdrawn': {
                const lastWeek = standing.weeks.at(-1)
                out.push({
                    entryId: row.entryId,
                    name: row.name,
                    week: standing.eliminatedInWeek ?? lastWeek?.week ?? 0,
                    teamName: teamNameOf(context, lastWeek?.pick?.teamId ?? null),
                    crestUrl: crestOfPick(context, lastWeek?.pick?.teamId),
                })
                break
            }
        }
    }

    const byName = (left: { name: string }, right: { name: string }) => {
        return left.name.localeCompare(right.name)
    }

    // The week being played: the one after the last settled week, once any result in it is in.
    const playingWeek = standings.lastSettledWeek + 1
    const thisWeek = [...standings.entries.values()].flatMap((standing) => {
        const entryWeek = standing.weeks.find((candidate) => {
            return candidate.week === playingWeek
        })
        return entryWeek === undefined ? [] : [entryWeek]
    })
    const isThrough = thisWeek.some((entryWeek) => {
        return entryWeek.outcome === 'through'
    })
    const isUnderWay = thisWeek.some((entryWeek) => {
        return entryWeek.outcome !== 'pending'
    })
    const waiting = thisWeek.filter((entryWeek) => {
        return entryWeek.outcome === 'pending'
    }).length
    // Rule 6 keeps everyone in only if everyone still in goes out. Once anyone is through,
    // that can't happen, so a player who lost is out, even before the last game.
    const standing = isThrough ? stillIn.length : stillIn.length + provisionallyOut.length
    const weekLabel = isUnderWay && standings.outcome.kind === 'running'
        ? `Week ${playingWeek} so far`
        : standings.lastSettledWeek === 0 ? 'Before Week 1' : `After Week ${standings.lastSettledWeek}`

    return {
        lastSettledWeek: standings.lastSettledWeek,
        stillIn: stillIn.sort(byName),
        provisionallyOut: provisionallyOut.sort(byName),
        out: out.sort((left, right) => {
            return right.week - left.week || left.name.localeCompare(right.name)
        }),
        totalEntries: standings.entries.size,
        weekLabel,
        headline: `${standing} of ${standings.entries.size} still standing`,
        waitingLine: isUnderWay && waiting > 0 ? `${waiting} still waiting on their game.` : null,
        mayBeOutLine: !isThrough && provisionallyOut.length > 0
            ? `${provisionallyOut.length} may be out. If everyone left goes out this week, they all stay in.`
            : null,
        winnerLine: winnerLineOf(context, prizeCents),
    }
}

function crestOfPick(context: ViewContext, teamId: string | null | undefined): string | null {
    if (teamId === undefined || teamId === null) {
        return null
    }

    return context.crestOf(teamId)
}

function winnerLineOf(context: ViewContext, prizeCents: number): string | null {
    const { outcome } = context.standings
    if (outcome.kind !== 'won') {
        return null
    }

    const names = outcome.winners.map(context.nameOf)
    if (names.length === 1) {
        return `🏆 ${names[0]} wins ${formatEuro(prizeCents)} after Week ${outcome.week}`
    }

    const split = splitPrize(prizeCents, names.length)
    return `🏆 ${names.join(', ')} share the prize: ${formatEuro(split.perWinnerCents)} each`
}
