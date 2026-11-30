// Created by Claude driven by Eddie Long on 2026-11-16.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState, cutoffOf } from '@/engine/testing/builder'

import type { ViewContext } from '../context'
import { latestRevealedWeek, picksTabs } from '../picks-reveal'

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

const threeWeeks = buildState({
    weeks: [
        { fixtures: [['Arsenal', 'Chelsea'], ['Everton', 'Fulham']] },
        { fixtures: [['Arsenal', 'Everton'], ['Chelsea', 'Fulham']] },
        { fixtures: [['Arsenal', 'Fulham'], ['Chelsea', 'Everton']] },
    ],
    entries: ['ann'],
    picks: { ann: ['Arsenal'] },
})

describe('latestRevealedWeek', () => {
    it('is Week 1 just after the Week 1 cut-off, although Week 2 is open', () => {
        const justAfter = new Date(cutoffOf(1).getTime() + 60 * 1000)

        expect(latestRevealedWeek(contextOf(threeWeeks, justAfter), 2)).toBe(1)
    })

    it('moves on to Week 2 once the Week 2 cut-off passes', () => {
        const justAfter = new Date(cutoffOf(2).getTime() + 60 * 1000)

        expect(latestRevealedWeek(contextOf(threeWeeks, justAfter), 3)).toBe(2)
    })

    it('falls back to the latest open week before any cut-off', () => {
        expect(latestRevealedWeek(contextOf(threeWeeks, beforeCutoff(1)), 1)).toBe(1)
    })

    it('is the latest open week when its own cut-off has passed', () => {
        expect(latestRevealedWeek(contextOf(threeWeeks, afterWeek(1)), 1)).toBe(1)
    })
})

describe('picksTabs', () => {
    it('has a tab for Week 2 as soon as it opens, although only Week 1 has picks to show', () => {
        const week1Settled = new Date(cutoffOf(1).getTime() + 5 * 60 * 60 * 1000)

        const tabs = picksTabs(contextOf(threeWeeks, week1Settled), 2, Number.NaN)

        expect(tabs.weekNumbers).toEqual([1, 2])
        expect(tabs.selectedWeek).toBe(1)
    })

    it('lets the player open the Week 2 tab, which is still locked', () => {
        const week1Settled = new Date(cutoffOf(1).getTime() + 5 * 60 * 60 * 1000)

        expect(picksTabs(contextOf(threeWeeks, week1Settled), 2, 2).selectedWeek).toBe(2)
    })

    it('ignores a week that has not opened, or a nonsense one', () => {
        const context = contextOf(threeWeeks, new Date(cutoffOf(1).getTime() + 60 * 1000))

        expect(picksTabs(context, 2, 3).selectedWeek).toBe(1)
        expect(picksTabs(context, 2, 0).selectedWeek).toBe(1)
        expect(picksTabs(context, 2, 1.5).selectedWeek).toBe(1)
    })

    it('has just one tab before Week 2 opens', () => {
        expect(picksTabs(contextOf(threeWeeks, beforeCutoff(1)), 1, Number.NaN).weekNumbers).toEqual([1])
    })
})
