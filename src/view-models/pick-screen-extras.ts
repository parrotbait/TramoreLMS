// Created by Claude driven by Eddie Long on 2026-11-22.
//
// Small facts that make the pick screen worth opening: what the crowd picked
// once picks close, which team we would pick for you if you
// do nothing, and why you are out. Pure, so each one is tested.

import { availableTeams } from '@/engine'
import type { EntryId, EntryWeek, TeamId } from '@/engine'

import { fixtureScoreLabel, fixturesOf, teamNameOf } from './context'
import type { ViewContext } from './context'

export interface Crowd {
    readonly topTeamName: string
    readonly topCount: number
    /** Players who picked a team this week. */
    readonly total: number
    /** Players who picked the same team as this player, this player included. `0` if they picked nothing. */
    readonly yourCount: number
}

/** What everyone picked this week. Only call it once picks have closed. `null` if nobody picked. */
export function crowdOf(context: ViewContext, entryId: EntryId, weekNumber: number): Crowd | null {
    const counts = new Map<TeamId, number>()
    let yourTeam: TeamId | null = null

    for (const [id, standing] of context.standings.entries) {
        const teamId = standing.weeks.find((entryWeek) => {
            return entryWeek.week === weekNumber
        })?.pick?.teamId
        if (teamId === undefined || teamId === null) {
            continue
        }

        counts.set(teamId, (counts.get(teamId) ?? 0) + 1)
        if (id === entryId) {
            yourTeam = teamId
        }
    }

    const ranked = [...counts].sort(([leftTeam, leftCount], [rightTeam, rightCount]) => {
        return rightCount - leftCount || teamNameOf(context, leftTeam).localeCompare(teamNameOf(context, rightTeam), 'en')
    })
    const top = ranked[0]
    if (top === undefined) {
        return null
    }

    return {
        topTeamName: teamNameOf(context, top[0]),
        topCount: top[1],
        total: [...counts.values()].reduce((sum, count) => {
            return sum + count
        }, 0),
        yourCount: yourTeam === null ? 0 : counts.get(yourTeam) ?? 0,
    }
}

/**
 * The team we would pick for a player who does nothing: the first one the
 * engine would auto-assign at the cut-off. `null` if there is none.
 */
export function fallbackTeamName(
    context: ViewContext,
    entryId: EntryId,
    weekNumber: number,
    asOf: Date,
): string | null {
    const first = availableTeams(context.state, context.standings, entryId, weekNumber, asOf)[0]

    return first === undefined ? null : first.fullName
}

/** Why a player is out, in a sentence or two, for the week they went out. `null` if they never went out. */
export function outCauseOf(context: ViewContext, entryId: EntryId): string | null {
    const weeks = context.standings.entries.get(entryId)?.weeks ?? []
    const lost = [...weeks].reverse().find((entryWeek) => {
        return entryWeek.outcome === 'out' && !entryWeek.reinstated
    })
    if (lost === undefined) {
        return null
    }

    const teamId = lost.pick?.teamId
    const picked = teamId === undefined || teamId === null ? null : teamNameOf(context, teamId)
    const fixture = teamId === undefined || teamId === null
        ? undefined
        : fixturesOf(context, lost.week).find((candidate) => {
            return candidate.homeTeamId === teamId || candidate.awayTeamId === teamId
        })
    const score = fixture === undefined ? null : fixtureScoreLabel(fixture)

    const verdict = lost.reason === 'draw'
        ? 'A draw is out.'
        : lost.reason === 'loss'
            ? 'A loss is out.'
            : lost.reason === 'pickOverride' ? 'The organiser put you out.' : ''
    const result = fixture === undefined || score === null
        ? ''
        : ` ${teamNameOf(context, fixture.homeTeamId)} ${score} ${teamNameOf(context, fixture.awayTeamId)}.`
    const pickedText = picked === null ? '' : ` You picked ${picked}.`

    return `Week ${lost.week}:${pickedText}${result} ${verdict}`.replace(/\s+/g, ' ').trim()
}

/** The lines shown under “Picks are closed”, in very simple English. */
export function crowdLines(crowd: Crowd, yourTeamName: string | null): readonly string[] {
    const lines = [`Most popular pick: ${crowd.topTeamName}, with ${crowd.topCount} of ${crowd.total} players.`]

    if (yourTeamName === null || crowd.yourCount === 0) {
        return lines
    }

    if (crowd.yourCount === 1) {
        lines.push(crowd.total === 1 ? `You are the only one who picked ${yourTeamName}.` : `Only you picked ${yourTeamName}.`)
    } else {
        const others = crowd.yourCount - 1
        lines.push(`You picked ${yourTeamName} with ${others} ${others === 1 ? 'other player' : 'other players'}.`)
    }

    return lines
}

export type SettledResultKind =
    | 'through'
    | 'out'
    | 'staysIn'

/** How the player’s last settled week went. Shown once, the first time they come back to it. */
export interface SettledResult {
    /** Stays the same for this player and this week, so the screen can show it just once. */
    readonly key: string
    readonly week: number
    readonly kind: SettledResultKind
    readonly headline: string
    readonly detail: string
    /** How many weeks before this one the player got through. For a kind word on the “You’re out” screen. */
    readonly weeksSurvived: number
}

/**
 * The result of the most recent week that has settled, for this player.
 * `null` if no week has settled yet, or the player had no game in it.
 */
export function settledResultOf(context: ViewContext, entryId: EntryId): SettledResult | null {
    const week = context.standings.lastSettledWeek
    if (week < 1) {
        return null
    }

    const entryWeek = context.standings.entries.get(entryId)?.weeks.find((candidate) => {
        return candidate.week === week
    })
    if (entryWeek === undefined || entryWeek.outcome === 'pending') {
        return null
    }

    const key = `${entryId}:${week}`
    const weeksSurvived = (context.standings.entries.get(entryId)?.weeks ?? []).filter((candidate) => {
        return candidate.week < week && (candidate.outcome === 'through' || candidate.reinstated)
    }).length
    if (entryWeek.reinstated) {
        return {
            key,
            week,
            weeksSurvived,
            kind: 'staysIn',
            headline: 'Everyone went out',
            detail: `Week ${week}: everyone who was in went out, so everyone stays in. Pick again for Week ${week + 1}.`,
        }
    }

    if (entryWeek.outcome === 'out') {
        return {
            key,
            week,
            weeksSurvived,
            kind: 'out',
            headline: 'You’re out',
            detail: outCauseOf(context, entryId) ?? `You went out in Week ${week}.`,
        }
    }

    const left = [...context.standings.entries.values()].filter((standing) => {
        return standing.status === 'in' || standing.status === 'provisionallyOut' || standing.status === 'winner'
    }).length
    const game = gameLineOf(context, entryWeek)

    return {
        key,
        week,
        weeksSurvived,
        kind: 'through',
        headline: 'You’re through!',
        detail: `${game === '' ? `Week ${week} done.` : `Week ${week}: ${game}.`} ${left} ${left === 1 ? 'player is' : 'players are'} left.`,
    }
}

/** For example “Man City 2–0 Fulham”. Empty if the pick had no game or no score. */
function gameLineOf(context: ViewContext, entryWeek: Pick<EntryWeek, 'week' | 'pick'>): string {
    const teamId = entryWeek.pick?.teamId
    if (teamId === undefined || teamId === null) {
        return ''
    }

    const fixture = fixturesOf(context, entryWeek.week).find((candidate) => {
        return candidate.homeTeamId === teamId || candidate.awayTeamId === teamId
    })
    const score = fixture === undefined ? null : fixtureScoreLabel(fixture)
    if (fixture === undefined || score === null) {
        return ''
    }

    return `${teamNameOf(context, fixture.homeTeamId)} ${score} ${teamNameOf(context, fixture.awayTeamId)}`
}
