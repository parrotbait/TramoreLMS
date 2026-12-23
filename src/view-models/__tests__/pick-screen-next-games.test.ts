// Created by Claude driven by Eddie Long on 2026-12-23.
//
// “Next games” on each team: its next opponents, for planning which team to save.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState } from '@/engine/testing/builder'

import type { ViewContext } from '../context'
import { buildPickScreen } from '../pick-screen'
import type { PickScreenModel } from '../pick-screen'

// Arsenal play every week. Away in 2, home in 3 and 4, away in 5, home in 6.
const state = buildState({
    weeks: [
        { fixtures: [['Arsenal', 'Chelsea'], ['Everton', 'Fulham']] },
        { fixtures: [['Chelsea', 'Arsenal'], ['Fulham', 'Everton']] },
        { fixtures: [['Arsenal', 'Everton'], ['Chelsea', 'Fulham']] },
        { fixtures: [['Arsenal', 'Fulham'], ['Everton', 'Chelsea']] },
        { fixtures: [['Everton', 'Arsenal'], ['Fulham', 'Chelsea']] },
        { fixtures: [['Arsenal', 'Chelsea'], ['Everton', 'Fulham']] },
    ],
    entries: ['ann'],
    picks: { ann: ['Fulham'] },
})

function contextOf(game: GameState, now: Date): ViewContext {
    return {
        state: game,
        standings: computeStandings(game, now),
        now,
        nameOf: (entryId) => {
            return entryId
        },
        plMatchdayOf: () => {
            return 16
        },
        crestOf: () => {
            return null
        },
    }
}

function teamNamed(model: PickScreenModel, name: string) {
    return model.fixtures.flatMap((fixture) => {
        return [fixture.home, fixture.away]
    }).find((team) => {
        return team.name === name
    })
}

describe('next games', () => {
    const model = buildPickScreen(contextOf(state, beforeCutoff(1)), 'ann', 1)

    it('lists the next four opponents, with the week and home or away', () => {
        expect(teamNamed(model, 'Arsenal')?.next).toEqual([
            { week: 2, opponent: 'Chelsea', isHome: false },
            { week: 3, opponent: 'Everton', isHome: true },
            { week: 4, opponent: 'Fulham', isHome: true },
            { week: 5, opponent: 'Everton', isHome: false },
        ])
    })

    it('starts from next week, not this one', () => {
        expect(teamNamed(model, 'Arsenal')?.next[0]?.week).toBe(2)
    })

    it('is shorter near the end of the season', () => {
        const shortSeason = buildState({
            weeks: [
                { fixtures: [['Arsenal', 'Chelsea']] },
                { fixtures: [['Everton', 'Arsenal']] },
            ],
            entries: ['ann'],
        })
        const late = buildPickScreen(contextOf(shortSeason, beforeCutoff(1)), 'ann', 1)

        expect(teamNamed(late, 'Arsenal')?.next).toEqual([{ week: 2, opponent: 'Everton', isHome: false }])
    })

    it('is empty once picks have closed, as it is for choosing', () => {
        const closed = buildPickScreen(contextOf(state, afterWeek(1)), 'ann', 1)

        expect(teamNamed(closed, 'Arsenal')?.next).toEqual([])
    })

    it('leaves out a game that has been moved', () => {
        const moved = buildState({
            weeks: [
                { fixtures: [['Arsenal', 'Chelsea']] },
                { fixtures: [['Arsenal', 'Everton', 'P']] },
                { fixtures: [['Arsenal', 'Fulham']] },
            ],
            entries: ['ann'],
        })
        const screen = buildPickScreen(contextOf(moved, beforeCutoff(1)), 'ann', 1)

        expect(teamNamed(screen, 'Arsenal')?.next).toEqual([{ week: 3, opponent: 'Fulham', isHome: true }])
    })

    it('uses the short names people say, so a name fits in its column', () => {
        const spurs = buildState({
            weeks: [
                { fixtures: [['Arsenal', 'Chelsea']] },
                { fixtures: [['Arsenal', 'Tottenham Hotspur']] },
            ],
            entries: ['ann'],
        })
        const screen = buildPickScreen(contextOf(spurs, beforeCutoff(1)), 'ann', 1)

        expect(teamNamed(screen, 'Arsenal')?.next).toEqual([{ week: 2, opponent: 'Spurs', isHome: true }])
    })
})
