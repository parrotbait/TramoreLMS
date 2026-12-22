// Created by Claude driven by Eddie Long on 2026-11-30.
//
// The result of the last settled week, shown once when the player comes back.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, buildState, cutoffOf } from '@/engine/testing/builder'

import type { ViewContext } from '../context'
import { settledResultOf } from '../pick-screen-extras'

function contextOf(state: GameState, now: Date): ViewContext {
    return {
        state,
        standings: computeStandings(state, now),
        now,
        nameOf: (entryId) => {
            return entryId
        },
        plMatchdayOf: (weekNumber) => {
            return weekNumber + 10
        },
        crestOf: () => {
            return null
        },
    }
}

// Week 1: Arsenal 2-0 Chelsea, Everton 0-0 Fulham. ann is through. bob lost. cat drew.
const settled = buildState({
    weeks: [
        { fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '0-0']] },
        { fixtures: [['Arsenal', 'Everton'], ['Chelsea', 'Fulham']] },
    ],
    entries: ['ann', 'bob', 'cat'],
    picks: { ann: ['Arsenal'], bob: ['Chelsea'], cat: ['Everton'] },
})

describe('settledResultOf', () => {
    const context = contextOf(settled, afterWeek(1))

    it('says “You’re through!” with the game and how many are left', () => {
        const result = settledResultOf(context, 'ann')

        expect(result).toEqual({
            key: 'ann:1',
            week: 1,
            kind: 'through',
            headline: 'You’re through!',
            detail: 'Week 1: Arsenal 2–0 Chelsea. 1 player is left.',
            weeksSurvived: 0,
        })
    })

    it('says “You’re out” with the reason, for a loss and for a draw', () => {
        expect(settledResultOf(context, 'bob')).toMatchObject({ kind: 'out', headline: 'You’re out' })
        expect(settledResultOf(context, 'bob')?.detail).toContain('You picked Chelsea')
        expect(settledResultOf(context, 'cat')?.detail).toContain('A draw is out.')
    })

    it('has a different key for each week, so it shows again the next week', () => {
        expect(settledResultOf(context, 'ann')?.key).toBe('ann:1')
        expect(settledResultOf(context, 'bob')?.key).toBe('bob:1')
    })

    it('is nothing before any week has settled', () => {
        const before = contextOf(settled, new Date(cutoffOf(1).getTime() - 60 * 60 * 1000))

        expect(settledResultOf(before, 'ann')).toBeNull()
    })

    it('says everyone stays in, not “through”, when everyone went out together', () => {
        const allOut = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea', '0-1']] }, { fixtures: [['Arsenal', 'Chelsea']] }],
            entries: ['ann'],
            picks: { ann: ['Arsenal'] },
        })

        const result = settledResultOf(contextOf(allOut, afterWeek(1)), 'ann')

        expect(result?.kind).toBe('staysIn')
        expect(result?.detail).toContain('everyone stays in')
        expect(result?.headline).not.toContain('through')
    })

    it('counts the earlier weeks a player got through, for the “You’re out” screen', () => {
        const lateOut = buildState({
            weeks: [
                { fixtures: [['Arsenal', 'Chelsea', '2-0']] },
                { fixtures: [['Arsenal', 'Everton', '1-0'], ['Chelsea', 'Fulham', '2-0']] },
            ],
            entries: ['ann', 'dan'],
            picks: { ann: ['Arsenal', 'Everton'], dan: ['Arsenal', 'Chelsea'] },
        })
        const context2 = contextOf(lateOut, afterWeek(2))

        expect(settledResultOf(context2, 'ann')).toMatchObject({ kind: 'out', week: 2, weeksSurvived: 1 })
        expect(settledResultOf(context, 'bob')).toMatchObject({ kind: 'out', week: 1, weeksSurvived: 0 })
    })
})
