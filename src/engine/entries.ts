// Created by Claude driven by Eddie Long on 2026-10-31.

import type { Week } from './types'

/**
 * Entries close this long before the Week 1 cut-off (Decision 4). A Stripe checkout stays open
 * for up to an hour, so anyone who starts paying before entries close can finish and still pick
 * their own team before the cut-off. Without this, a late payer gets an auto-pick.
 */
export const ENTRY_CLOSE_BUFFER_MS = 60 * 60 * 1000

/** When entries close, or `null` while Week 1 has no cut-off yet. */
export function entriesCloseAt(weekOne: Week | undefined): Date | null {
    if (weekOne === undefined || weekOne.cutoffAt === null) {
        return null
    }

    return new Date(weekOne.cutoffAt.getTime() - ENTRY_CLOSE_BUFFER_MS)
}

export function areEntriesOpen(entriesOpenSetting: boolean, weekOne: Week | undefined, now: Date): boolean {
    if (!entriesOpenSetting) {
        return false
    }

    const closesAt = entriesCloseAt(weekOne)
    if (closesAt === null) {
        return true
    }

    return now.getTime() < closesAt.getTime()
}
