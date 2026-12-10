// Created by Claude driven by Eddie Long on 2026-11-22.
//
// Which week the standings grid opens on. In its own file, with no imports of
// code, so the grid in the browser does not pull the rules engine with it.

interface WeekColumn {
    readonly number: number
    /** Players still in after this week. `null` until the week settles. */
    readonly survivorsAfter: number | null
}

/**
 * The first week that has not settled, as that is where the game is now.
 * After the last week has settled, the last week. `null` if there are no weeks.
 */
export function currentProgressionWeek(weeks: readonly WeekColumn[]): number | null {
    const live = weeks.find((week) => {
        return week.survivorsAfter === null
    })

    return live?.number ?? weeks.at(-1)?.number ?? null
}

/**
 * How big each crest is. Early in the season there are only a few weeks, so the
 * crests can be large. They shrink as weeks are added, so the season still fits.
 */
export interface CellSize {
    /** The width of one week column, in pixels. */
    readonly column: number
    /** The square around each crest, in pixels. Set inline, so it never depends on a CSS class. */
    readonly box: number
    readonly crest: number
}

const LARGE: CellSize = { column: 64, box: 56, crest: 40 }
const MEDIUM: CellSize = { column: 52, box: 44, crest: 30 }
const SMALL: CellSize = { column: 40, box: 36, crest: 24 }

export function cellSizeFor(weekCount: number): CellSize {
    if (weekCount <= 4) {
        return LARGE
    }

    return weekCount <= 8 ? MEDIUM : SMALL
}
