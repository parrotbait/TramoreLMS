// Created by Claude driven by Eddie Long on 2026-12-18.
//
// Text messages for the WhatsApp group, one for each point in a week. Pure, so they are tested.
//
//   weekStartText     when a week opens: the games, the cut-off, how many are still in
//   picksClosedText   after the cut-off: how many picked each team, with some banter
//   weekResultsText   when the week has finished: who got through, who went out, and why
//
// Like the reminder, they hold counts only, never names (Decision 11).

import { isEligibleForWeek } from '@/engine'
import type { EntryWeek, Fixture, TeamId } from '@/engine'
import { dublinDayKey, formatDublin, formatDublinDay, formatDublinTime } from '@/lib/format'
import { fixturesOf, teamNameOf } from '@/view-models/context'
import type { ViewContext } from '@/view-models/context'

import { buybackLine, picksImageModel, statusImageModel } from './models'
import type { ShareSettings } from './models'

/** The most popular team gets a line only when at least this share of players are on it. */
const CROWD_SHARE = 0.2

/** Above this many teams with one player each, the message gives a count, not the names. */
const MAX_LONE_NAMES = 3

/** How many used-up teams, and teams that knocked players out, to list. */
const MAX_TEAMS_LISTED = 3

/** A winning pick made by this many players or fewer is a “best pick”. */
const BEST_PICK_MAX_PLAYERS = 2

/** Said after the teams that only one player picked. */
const LONE_REMARK = 'Brave, or they know something.'

export function weekStartText(context: ViewContext, settings: ShareSettings, weekNumber: number): string {
    const { state, standings } = context
    const week = state.weeks.find((candidate) => {
        return candidate.number === weekNumber
    })
    const stillIn = state.entries.filter((entry) => {
        return isEligibleForWeek(state, standings, entry.id, weekNumber)
    })
    const cutoff = week?.cutoffAt === null || week === undefined ? 'the cut-off (time to be confirmed)' : formatDublin(week.cutoffAt)

    const lines = [
        `Week ${weekNumber} is open (PL Matchday ${context.plMatchdayOf(weekNumber)})`,
        `${stillIn.length} still in. Pick by ${cutoff}.`,
        ...gameLines(context, weekNumber),
    ]

    const stillInIds = new Set(stillIn.map((entry) => {
        return entry.id
    }))
    const usedCounts = countBy(state.picks
        .filter((pick) => {
            return pick.week < weekNumber && pick.teamId !== null && stillInIds.has(pick.entryId)
        })
        .map((pick) => {
            return pick.teamId
        }))
    const mostUsed = [...usedCounts.entries()]
        .filter(([, count]) => {
            return count >= 2
        })
        .sort(([leftId, left], [rightId, right]) => {
            return right - left || teamNameOf(context, leftId).localeCompare(teamNameOf(context, rightId))
        })
        .slice(0, MAX_TEAMS_LISTED)
    if (mostUsed.length > 0) {
        const listed = mostUsed.map(([teamId, count]) => {
            return `${teamNameOf(context, teamId)} (${count})`
        })
        lines.push('', `Most used so far: ${listed.join(', ')}. No going back on those.`)
    }

    const buyback = buybackLine(context, settings, weekNumber)
    lines.push('', ...(buyback === null ? [] : [buyback]), `Pick here: ${siteOf(settings)}/pick`)

    return lines.join('\n')
}

/** `null` before the cut-off, because picks stay hidden until then. */
export function picksClosedText(context: ViewContext, settings: ShareSettings, weekNumber: number): string | null {
    const model = picksImageModel(context, settings, weekNumber)
    if (!model.isRevealed) {
        return null
    }

    const autoPicks = [...context.standings.entries.values()].filter((standing) => {
        const source = weekOf(standing.weeks, weekNumber)?.pick?.source
        return source === 'auto' || source === 'autoPass'
    }).length
    const fixtures = fixturesOf(context, weekNumber)

    const lines = [
        `Picks are in for Week ${weekNumber} (PL Matchday ${context.plMatchdayOf(weekNumber)})`,
        `${model.total} ${plural(model.total, 'player')} picked.`,
        '',
        ...model.teams.map((team) => {
            const opponent = team.teamId === null ? null : opponentOf(fixtures, team.teamId)
            const against = opponent === null ? '' : ` (v ${teamNameOf(context, opponent)})`
            return `${team.count}  ${team.teamName}${against}`
        }),
        '',
    ]

    const busiest = model.teams[0]
    const isCrowded = busiest !== undefined && busiest.count >= 2 && busiest.count >= model.total * CROWD_SHARE
    if (busiest !== undefined && busiest.teamId !== null && isCrowded) {
        lines.push(`${busiest.count} of you are on ${busiest.teamName}. No pressure, ${busiest.teamName}.`)
    }

    const lone = model.teams.filter((team) => {
        return team.count === 1 && team.teamId !== null
    })
    if (lone.length === 1) {
        lines.push(`Only 1 player went for ${lone[0]?.teamName}. ${LONE_REMARK}`)
    } else if (lone.length > 1 && lone.length <= MAX_LONE_NAMES) {
        lines.push(`${listOf(lone.map((team) => {
            return team.teamName
        }))} have 1 player each. ${LONE_REMARK}`)
    } else if (lone.length > MAX_LONE_NAMES) {
        lines.push(`${lone.length} teams have just 1 player each. ${LONE_REMARK}`)
    }

    lines.push(autoPicks === 0
        ? 'Everyone picked. No auto-picks. Very organised.'
        : `The computer picked for ${autoPicks} of you. It thanks you for your trust.`)
    lines.push('Good luck.')

    return lines.join('\n')
}

/** `null` until every result in the week is final. */
export function weekResultsText(context: ViewContext, settings: ShareSettings, weekNumber: number): string | null {
    const { standings, state } = context
    if (standings.lastSettledWeek < weekNumber) {
        return null
    }

    const played = [...standings.entries.values()]
        .map((standing) => {
            return weekOf(standing.weeks, weekNumber)
        })
        .filter((entryWeek): entryWeek is EntryWeek => {
            return entryWeek !== undefined && entryWeek.outcome !== 'pending'
        })
    const out = played.filter((entryWeek) => {
        return entryWeek.outcome === 'out' && !entryWeek.reinstated
    })
    const through = played.length - out.length
    const status = statusImageModel(context, settings, weekNumber)
    const fixtures = fixturesOf(context, weekNumber)

    const lines = [
        `Week ${weekNumber} results (PL Matchday ${context.plMatchdayOf(weekNumber)})`,
        `${through} through, ${out.length} out.`,
    ]
    if (played.some((entryWeek) => {
        return entryWeek.reinstated
    })) {
        lines.push('Everyone still in lost, so everyone stays in. We go again.')
    }

    lines.push(`${status.headline}.`)

    const knockedOut = [...countBy(out.map((entryWeek) => {
        return entryWeek.pick?.teamId ?? null
    })).entries()]
        .filter((entry): entry is [TeamId, number] => {
            return entry[0] !== null
        })
        .sort(([leftId, left], [rightId, right]) => {
            return right - left || teamNameOf(context, leftId).localeCompare(teamNameOf(context, rightId))
        })
        .slice(0, MAX_TEAMS_LISTED)
    if (knockedOut.length > 0) {
        lines.push('', 'Who did the damage:')
        for (const [teamId, count] of knockedOut) {
            lines.push(`${teamNameOf(context, teamId)}${resultPhrase(context, fixtures, teamId)}: ${count} out`)
        }
    }

    const winners = [...countBy(played
        .filter((entryWeek) => {
            return entryWeek.reason === 'win'
        })
        .map((entryWeek) => {
            return entryWeek.pick?.teamId ?? null
        })).entries()]
        .filter((entry): entry is [TeamId, number] => {
            return entry[0] !== null
        })
        .sort(([leftId, left], [rightId, right]) => {
            return left - right || teamNameOf(context, leftId).localeCompare(teamNameOf(context, rightId))
        })
    const best = winners[0]
    if (best !== undefined && winners.length > 1 && best[1] <= BEST_PICK_MAX_PLAYERS) {
        const players = `${best[1]} ${plural(best[1], 'player')}`
        lines.push(`Best pick: ${teamNameOf(context, best[0])}. Only ${players} picked them, and they won. Fair play.`)
    }

    lines.push('')
    if (status.winnerLine !== null) {
        // The image puts a trophy in front. The text leaves emojis to whoever sends it.
        lines.push(status.winnerLine.replace(/^\p{Extended_Pictographic}\s*/u, ''))
    }

    const buyback = buybackLine(context, settings, weekNumber)
    if (buyback !== null) {
        lines.push(buyback)
    }

    const nextWeek = state.weeks.find((candidate) => {
        return candidate.number === weekNumber + 1
    })
    if (status.winnerLine === null && nextWeek?.cutoffAt !== null && nextWeek !== undefined) {
        lines.push(`Next cut-off: ${formatDublin(nextWeek.cutoffAt)}.`)
    }

    lines.push(`Standings: ${siteOf(settings)}/standings`)

    return lines.join('\n')
}

/** The week's games, under a heading for each Irish day. */
function gameLines(context: ViewContext, weekNumber: number): string[] {
    const lines: string[] = []
    let day: string | null = null
    for (const fixture of fixturesOf(context, weekNumber)) {
        const key = dublinDayKey(fixture.kickoffAt)
        if (key !== day) {
            day = key
            lines.push('', formatDublinDay(fixture.kickoffAt))
        }

        const moved = fixture.state.kind === 'postponed' ? ' (moved)' : ''
        const home = teamNameOf(context, fixture.homeTeamId)
        const away = teamNameOf(context, fixture.awayTeamId)
        lines.push(`${formatDublinTime(fixture.kickoffAt)}  ${home} v ${away}${moved}`)
    }

    return lines
}

/** For example “ lost 0–2 to Arsenal” or “ drew 1–1 with Fulham”. Empty when there is no score. */
function resultPhrase(context: ViewContext, fixtures: readonly Fixture[], teamId: TeamId): string {
    const fixture = fixtures.find((candidate) => {
        return candidate.homeTeamId === teamId || candidate.awayTeamId === teamId
    })
    if (fixture === undefined) {
        return ''
    }

    const score = fixture.override?.kind === 'result'
        ? fixture.override
        : fixture.override === undefined && fixture.state.kind === 'finished'
            ? fixture.state
            : null
    if (score === null) {
        return ''
    }

    const isHome = fixture.homeTeamId === teamId
    const mine = isHome ? score.home : score.away
    const theirs = isHome ? score.away : score.home
    const opponent = teamNameOf(context, isHome ? fixture.awayTeamId : fixture.homeTeamId)
    if (mine === theirs) {
        return ` drew ${mine}–${theirs} with ${opponent}`
    }

    return mine < theirs ? ` lost ${mine}–${theirs} to ${opponent}` : ` beat ${opponent} ${mine}–${theirs}`
}

function opponentOf(fixtures: readonly Fixture[], teamId: TeamId): TeamId | null {
    const fixture = fixtures.find((candidate) => {
        return candidate.homeTeamId === teamId || candidate.awayTeamId === teamId
    })
    if (fixture === undefined) {
        return null
    }

    return fixture.homeTeamId === teamId ? fixture.awayTeamId : fixture.homeTeamId
}

function weekOf(weeks: readonly EntryWeek[], weekNumber: number): EntryWeek | undefined {
    return weeks.find((candidate) => {
        return candidate.week === weekNumber
    })
}

function countBy<Key>(keys: readonly Key[]): Map<Key, number> {
    const counts = new Map<Key, number>()
    for (const key of keys) {
        counts.set(key, (counts.get(key) ?? 0) + 1)
    }

    return counts
}

/** “Chelsea”, “Chelsea and Everton”, “Chelsea, Everton and Fulham”. */
function listOf(names: readonly string[]): string {
    if (names.length <= 1) {
        return names.join('')
    }

    return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

function plural(count: number, word: string): string {
    return count === 1 ? word : `${word}s`
}

function siteOf(settings: ShareSettings): string {
    return settings.siteUrl.replace(/\/$/, '')
}
