// Created by Claude driven by Eddie Long on 2026-12-18.
//
// A club’s form: its last few results, from the season’s matches the main feed
// already gives the tick. Pure, so it is tested.

import type { FeedMatch } from './types'

export type FormResult =
    | 'W'
    | 'D'
    | 'L'

/** How many results make up a club’s form. */
export const FORM_LENGTH = 5

/** The club’s last results, oldest first. Only finished games with a score count. */
export function formOf(
    matches: readonly FeedMatch[],
    teamName: string,
    length: number = FORM_LENGTH,
): readonly FormResult[] {
    return matches
        .filter((match) => {
            const isTheirs = match.home.name === teamName || match.away.name === teamName
            return isTheirs && match.status === 'finished' && match.score !== null
        })
        .sort((left, right) => {
            return left.kickoffAt.getTime() - right.kickoffAt.getTime()
        })
        .slice(-length)
        .map((match) => {
            const score = match.score ?? { home: 0, away: 0 }
            const isHome = match.home.name === teamName
            const mine = isHome ? score.home : score.away
            const theirs = isHome ? score.away : score.home
            if (mine === theirs) {
                return 'D'
            }

            return mine > theirs ? 'W' : 'L'
        })
}

/** Reads form saved as text, such as “WDLWW”. Anything else is skipped. */
export function parseForm(saved: string): readonly FormResult[] {
    return [...saved].filter((letter): letter is FormResult => {
        return letter === 'W' || letter === 'D' || letter === 'L'
    })
}
