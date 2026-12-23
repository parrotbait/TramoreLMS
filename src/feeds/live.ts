// Created by Claude driven by Eddie Long on 2026-12-23.
//
// Live scores from football-data.org, for the pick screen while games are being played.
// It asks for the matches of the days around now, in one call, so the cost does not grow
// with the number of games. The scores are cached for a minute (src/player/live-cache.ts),
// because the free plan allows only 10 calls a minute.

import { z } from 'zod'

import { FEED_TIMEOUT_MS } from './football-data'

const API_BASE = 'https://api.football-data.org/v4'

const responseSchema = z.object({
    matches: z.array(z.object({
        id: z.number().int(),
        status: z.string(),
        score: z.object({
            fullTime: z.object({
                home: z.number().int().nullable(),
                away: z.number().int().nullable(),
            }),
        }),
    })),
})

/**
 * Where a game is, as far as the feed says. `over` covers a game that has finished, been moved or
 * been stopped: none of them is live. `notStarted` is a game the feed has not caught up with yet.
 */
export type LivePhase =
    | 'inPlay'
    | 'halfTime'
    | 'notStarted'
    | 'over'

export interface LiveMatch {
    /** The football-data.org match id, the same as `externalId` on our fixtures. */
    readonly externalId: number
    readonly phase: LivePhase
    /** The score so far. `null` if the feed has not given one. */
    readonly score: { readonly home: number; readonly away: number } | null
}

export function parseLiveMatches(body: unknown): readonly LiveMatch[] {
    return responseSchema.parse(body).matches.map((match): LiveMatch => {
        const { home, away } = match.score.fullTime
        return {
            externalId: match.id,
            phase: phaseOf(match.status),
            score: home === null || away === null ? null : { home, away },
        }
    })
}

function phaseOf(status: string): LivePhase {
    switch (status) {
        case 'IN_PLAY':
        case 'LIVE':
            return 'inPlay'
        case 'PAUSED':
            return 'halfTime'
        case 'SCHEDULED':
        case 'TIMED':
            return 'notStarted'
        default:
            return 'over'
    }
}

/** The matches from `dateFrom` to `dateTo`, as UTC dates such as “2026-12-26”. */
export async function fetchLiveMatches(
    token: string,
    dateFrom: string,
    dateTo: string,
    fetchImpl: typeof fetch = fetch,
): Promise<readonly LiveMatch[]> {
    const response = await fetchImpl(`${API_BASE}/competitions/PL/matches?dateFrom=${dateFrom}&dateTo=${dateTo}`, {
        headers: { 'X-Auth-Token': token },
        cache: 'no-store',
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
    })
    if (!response.ok) {
        throw new Error(`football-data.org returned ${response.status} ${response.statusText}`)
    }

    return parseLiveMatches(await response.json())
}
