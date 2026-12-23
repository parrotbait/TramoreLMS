// Created by Claude driven by Eddie Long on 2026-12-23.
//
// Whether a game is being played right now, for the pick screen. The clock decides that a game
// might be on: from kick-off until a little over two hours later. The feed, when it can, adds the
// score and says if the game is over. If the feed is down, or behind, the game still shows as live,
// without a score. So the screen is never wrong about a game being on, and never blocked by the feed.

import type { LiveMatch } from '@/feeds/live'
import type { LiveInfo } from '@/view-models/context'

/** A game, with half time and stoppage time, is over well inside this. */
export const IN_PLAY_WINDOW_MS = 125 * 60_000

export function isInPlayWindow(kickoffAt: Date, now: Date): boolean {
    const elapsed = now.getTime() - kickoffAt.getTime()
    return elapsed >= 0 && elapsed < IN_PLAY_WINDOW_MS
}

/** The parts of a fixture row this needs. */
export interface LiveCandidate {
    readonly externalId: number
    readonly kickoffAt: Date
    readonly state: 'scheduled' | 'finished' | 'postponed' | 'abandoned'
    /** An organiser has set the result. */
    readonly hasOverride: boolean
}

/**
 * `feed` is `null` when the feed could not be reached.
 * The result is `null` for a game that is not being played.
 */
export function liveInfoOf(
    fixture: LiveCandidate,
    feed: ReadonlyMap<number, LiveMatch> | null,
    now: Date,
): LiveInfo | null {
    if (fixture.state !== 'scheduled' || fixture.hasOverride || !isInPlayWindow(fixture.kickoffAt, now)) {
        return null
    }

    const match = feed?.get(fixture.externalId)
    if (match === undefined) {
        return { score: null, isHalfTime: false, minute: null }
    }

    switch (match.phase) {
        case 'over':
            return null
        case 'notStarted':
            return { score: null, isHalfTime: false, minute: null }
        case 'halfTime':
            return { score: match.score, isHalfTime: true, minute: null }
        case 'inPlay':
            return { score: match.score, isHalfTime: false, minute: null }
    }
}

/** The parts of a fixture row the lookup needs. */
export interface LiveFixtureRow {
    readonly id: string
    readonly externalId: number
    readonly kickoffAt: Date
    readonly state: LiveCandidate['state']
    readonly overrideKind: 'result' | 'void' | null
}

/**
 * Answers “is this game being played now?” for every game of a competition. The feed is only asked when
 * a game might be on, so outside games it costs nothing. `undefined` means nothing is live, and a demo
 * never is. `loadFeed` gives the feed’s games by match id, or `null` when it cannot be reached.
 */
export async function liveLookupFor(
    fixtures: readonly LiveFixtureRow[],
    isDemo: boolean,
    now: Date,
    loadFeed: () => Promise<ReadonlyMap<number, LiveMatch> | null>,
): Promise<((fixtureId: string) => LiveInfo | null) | undefined> {
    const mightBeOn = fixtures.some((fixture) => {
        return fixture.state === 'scheduled' && isInPlayWindow(fixture.kickoffAt, now)
    })
    if (isDemo || !mightBeOn) {
        return undefined
    }

    const feed = await loadFeed()
    const byId = new Map(fixtures.map((fixture) => {
        const candidate = { ...fixture, hasOverride: fixture.overrideKind !== null }
        return [fixture.id, liveInfoOf(candidate, feed, now)] as const
    }))

    return (fixtureId) => {
        return byId.get(fixtureId) ?? null
    }
}
