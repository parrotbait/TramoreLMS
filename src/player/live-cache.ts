// Created by Claude driven by Eddie Long on 2026-12-23.
//
// The live scores, fetched at most once a minute for the whole site. The free football-data.org plan
// allows 10 calls a minute, and the hourly tick uses it too. The cache is shared, so a hundred players
// looking at once cost one call. If the call fails, “nothing” is kept for the minute as well, so a
// feed that is down is not hit again by every page.

import { unstable_cache } from 'next/cache'

import { fetchLiveMatches } from '@/feeds/live'
import type { LiveMatch } from '@/feeds/live'

const CACHE_SECONDS = 60
const DAY_MS = 24 * 60 * 60 * 1000

const cachedLiveMatches = unstable_cache(
    async (dateFrom: string, dateTo: string): Promise<readonly LiveMatch[] | null> => {
        const token = process.env['FOOTBALL_DATA_TOKEN']
        if (token === undefined || token === '') {
            return null
        }

        try {
            return await fetchLiveMatches(token, dateFrom, dateTo)
        } catch (error) {
            console.warn('Could not fetch the live scores:', error instanceof Error ? error.message : error)
            return null
        }
    },
    ['football-data-live-matches'],
    { revalidate: CACHE_SECONDS },
)

/** The matches of the day before to the day after `now`, by match id, or `null` if the feed could not be reached. */
export async function liveMatchesAround(now: Date): Promise<ReadonlyMap<number, LiveMatch> | null> {
    const dateFrom = utcDate(new Date(now.getTime() - DAY_MS))
    const dateTo = utcDate(new Date(now.getTime() + DAY_MS))
    const matches = await cachedLiveMatches(dateFrom, dateTo)
    if (matches === null) {
        return null
    }

    return new Map(matches.map((match) => {
        return [match.externalId, match] as const
    }))
}

function utcDate(date: Date): string {
    return date.toISOString().slice(0, 10)
}
