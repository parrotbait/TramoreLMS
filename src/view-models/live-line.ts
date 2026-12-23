// Created by Claude driven by Eddie Long on 2026-12-23.
//
// What the live strip on the pick screen says about the player's team while its game is on.
// It is worked out from the score and the minute, so it is always true: it says how many goals are
// needed, and only talks about time when there is little left. It never says that a draw is out.
// Players know that.
//
// `mood` is for the colour: gold when winning. A draw is out, so level is shown as a warning, like losing.

export type LiveMood =
    | 'winning'
    | 'level'
    | 'losing'

export interface LiveLine {
    readonly mood: LiveMood
    readonly text: string
}

interface LiveInput {
    /** Goals by the player’s team. */
    readonly mine: number
    /** Goals by the other team. */
    readonly theirs: number
    /** The match minute, or `null` if it is not known. Then nothing is said about time. */
    readonly minute: number | null
}

/** From this minute, a win is “nearly there” and a level game needs a goal “soon”. */
const LATE_MINUTE = 75

/** From this minute, a team that is behind is told time is running out. */
const RUNNING_OUT_MINUTE = 80

/** Before this minute, a team that is behind is told there is plenty of time. */
const EARLY_MINUTE = 30

export function liveLineOf({ mine, theirs, minute }: LiveInput): LiveLine {
    const gap = mine - theirs
    if (gap > 0) {
        const isLate = minute !== null && minute >= LATE_MINUTE
        return { mood: 'winning', text: isLate ? 'Winning. Nearly there.' : 'You’re winning.' }
    }

    if (gap === 0) {
        const isLate = minute !== null && minute >= LATE_MINUTE
        return { mood: 'level', text: isLate ? 'Level. You need a goal soon.' : 'Level. You need a goal.' }
    }

    // Behind by `-gap` goals. One more than that wins it.
    const needed = goalsText(-gap + 1)
    if (minute !== null && minute < EARLY_MINUTE) {
        return { mood: 'losing', text: 'Behind, but plenty of time.' }
    }

    if (minute !== null && minute >= RUNNING_OUT_MINUTE) {
        return { mood: 'losing', text: `Time’s running out. You need ${needed}.` }
    }

    return { mood: 'losing', text: `Losing. You need ${needed}.` }
}

function goalsText(count: number): string {
    return count === 1 ? 'a goal' : `${count} goals`
}
