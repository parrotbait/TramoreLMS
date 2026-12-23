// Created by Claude driven by Eddie Long on 2026-12-23.
//
// The “My run” card: one player's weeks so far, as an image to share. It only holds weeks whose picks
// can be seen (the cut-off has passed), so it never gives away a pick that can still be changed.
// Pure, so it is tested.

import type { EntryId } from '@/engine'
import { formatEuro } from '@/lib/format'
import type { ViewContext } from '@/view-models/context'
import { teamNameOf } from '@/view-models/context'

import { statusImageModel } from './models'
import type { ShareSettings } from './models'

export interface RunWeek {
    readonly week: number
    readonly teamName: string
    readonly crestUrl: string | null
    readonly result: 'through' | 'out' | 'pending'
}

export interface RunImageModel {
    readonly title: string
    readonly playerName: string
    /** For example “Still standing” or “Out in Week 7”. */
    readonly headline: string
    readonly subline: string
    readonly weeks: readonly RunWeek[]
    /** For example “61 of 132 still standing”. */
    readonly standingLine: string
    readonly footer: string
    readonly isOut: boolean
}

/** `null` until a week’s picks can be seen, as there is nothing to show before then. */
export function runImageModel(context: ViewContext, settings: ShareSettings, entryId: EntryId): RunImageModel | null {
    const standing = context.standings.entries.get(entryId)
    if (standing === undefined) {
        return null
    }

    const revealed = context.state.weeks
        .filter((week) => {
            return week.cutoffAt !== null && context.now.getTime() >= week.cutoffAt.getTime()
        })
        .map((week) => {
            return week.number
        })
    const shown = standing.weeks.filter((entryWeek) => {
        return revealed.includes(entryWeek.week) && entryWeek.pick !== undefined
    })
    const latestWeek = Math.max(...revealed)
    if (shown.length === 0) {
        return null
    }

    const weeks = shown.map((entryWeek): RunWeek => {
        const teamId = entryWeek.pick?.teamId ?? null
        return {
            week: entryWeek.week,
            teamName: teamNameOf(context, teamId),
            crestUrl: teamId === null ? null : context.crestOf(teamId),
            result: entryWeek.reinstated || entryWeek.outcome === 'through'
                ? 'through'
                : entryWeek.outcome === 'out' ? 'out' : 'pending',
        }
    })
    const survived = weeks.filter((week) => {
        return week.result === 'through'
    }).length

    const isWinner = context.standings.outcome.kind === 'won' && context.standings.outcome.winners.includes(entryId)
    const isDecided = [...context.standings.entries.values()].some((other) => {
        return other.weeks.find((entryWeek) => {
            return entryWeek.week === latestWeek
        })?.outcome === 'through'
    })
    const isOut = !isWinner && (standing.status === 'out'
        || standing.status === 'withdrawn'
        || (standing.status === 'provisionallyOut' && isDecided))
    const outWeek = standing.eliminatedInWeek ?? weeks.findLast((week) => {
        return week.result === 'out'
    })?.week ?? latestWeek

    return {
        title: settings.competitionName,
        playerName: context.nameOf(entryId),
        headline: isWinner ? 'Winner' : isOut ? `Out in Week ${outWeek}` : 'Still standing',
        subline: sublineOf(isWinner, isOut, survived),
        weeks,
        standingLine: statusImageModel(context, settings, latestWeek).headline,
        footer: `Prize ${formatEuro(settings.prizeCents)} · ${settings.siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}`,
        isOut,
    }
}

function sublineOf(isWinner: boolean, isOut: boolean, survived: number): string {
    const weeks = `${survived} ${survived === 1 ? 'week' : 'weeks'}`
    if (isWinner) {
        return `Last one standing, after ${weeks}`
    }

    if (isOut) {
        return survived === 0 ? 'Blame the referee.' : `Lasted ${weeks}. Blame the referee.`
    }

    return survived === 0 ? 'Waiting on this week’s result.' : `Survived ${weeks} in a row`
}
