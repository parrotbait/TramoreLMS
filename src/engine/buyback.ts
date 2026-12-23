// Created by Claude driven by Eddie Long on 2026-10-31.
//
// Rule 3: a Week 1 loser can buy back in until the Week 2 cut-off.

import type { Standings } from './standings'
import type { EntryId, GameState } from './types'

/** Open until the Week 2 cut-off. Open while Week 2 has no cut-off yet. */
export function isBuybackWindowOpen(state: GameState, now: Date): boolean {
    const weekTwo = state.weeks.find((week) => {
        return week.number === 2
    })

    if (weekTwo === undefined || weekTwo.cutoffAt === null) {
        return true
    }

    return now.getTime() < weekTwo.cutoffAt.getTime()
}

export function isBuybackAvailable(
    state: GameState,
    standings: Standings,
    now: Date,
    entryId: EntryId,
): boolean {
    const entry = state.entries.find((candidate) => {
        return candidate.id === entryId
    })
    if (entry === undefined || entry.boughtBack || entry.withdrawnFromWeek !== undefined) {
        return false
    }

    const weekOne = standings.entries.get(entryId)?.weeks.find((entryWeek) => {
        return entryWeek.week === 1
    })
    const isWeekOneLoser = standings.lastSettledWeek >= 1
        && weekOne !== undefined
        && weekOne.outcome === 'out'
        && !weekOne.reinstated
    if (!isWeekOneLoser) {
        return false
    }

    return isBuybackWindowOpen(state, now)
}

/**
 * Online buy-back closes this long before the Week 2 cut-off, like entries do (see
 * `ENTRY_CLOSE_BUFFER_MS`). A Stripe checkout stays open for up to an hour. Without the
 * buffer, a payment could finish after the cut-off, when a single survivor has already been
 * named the winner, and turn that win back into a running game.
 */
export const BUYBACK_CLOSE_BUFFER_MS = 60 * 60 * 1000

/** What a player is offered online. The admin can still record a buy-back by hand until the cut-off. */
export function isOnlineBuybackAvailable(
    state: GameState,
    standings: Standings,
    now: Date,
    entryId: EntryId,
): boolean {
    if (!isBuybackAvailable(state, standings, now, entryId)) {
        return false
    }

    const cutoffAt = state.weeks.find((week) => {
        return week.number === 2
    })?.cutoffAt
    if (cutoffAt === null || cutoffAt === undefined) {
        return true
    }

    return now.getTime() < cutoffAt.getTime() - BUYBACK_CLOSE_BUFFER_MS
}
