// Created by Claude driven by Eddie Long on 2026-12-21.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState } from '@/engine/testing/builder'

import type { ViewContext } from '../context'
import { buildStandings } from '../standings'

function contextOf(state: GameState, now: Date): ViewContext {
    return {
        state,
        standings: computeStandings(state, now),
        now,
        nameOf: (entryId) => {
            return entryId
        },
        plMatchdayOf: (weekNumber) => {
            return weekNumber + 15
        },
        crestOf: () => {
            return null
        },
    }
}

describe('the standings header while a week is being played', () => {
    // Arsenal have won. Everton have not played yet.
    const partWay = buildState({
        weeks: [{ fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham']] }],
        entries: ['Aoife', 'Bríd', 'Ciarán', 'Dara'],
        picks: { Aoife: ['Arsenal'], Bríd: ['Arsenal'], Ciarán: ['Chelsea'], Dara: ['Everton'] },
    })

    it('counts a loser as out once anyone is through, as nobody can be saved by rule 6 then', () => {
        const model = buildStandings(contextOf(partWay, afterWeek(1)), 30_000)

        expect(model.headline).toBe('3 of 4 still standing')
        expect(model.weekLabel).toBe('Week 1 so far')
        expect(model.waitingLine).toBe('1 still waiting on their game.')
        expect(model.mayBeOutLine).toBeNull()
    })

    it('keeps a loser in, with a note, while everyone still in could yet go out together', () => {
        // Arsenal lost. Everton have not played. Nobody is through, so rule 6 could still apply.
        const nobodyThrough = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea', '0-2'], ['Everton', 'Fulham']] }],
            entries: ['Aoife', 'Bríd'],
            picks: { Aoife: ['Arsenal'], Bríd: ['Everton'] },
        })
        const model = buildStandings(contextOf(nobodyThrough, afterWeek(1)), 30_000)

        expect(model.headline).toBe('2 of 2 still standing')
        expect(model.mayBeOutLine).toBe('1 may be out. If everyone left goes out this week, they all stay in.')
    })

    it('says before Week 1 before any game is played, with no extra lines', () => {
        const model = buildStandings(contextOf(partWay, beforeCutoff(1)), 30_000)

        expect(model.weekLabel).toBe('Before Week 1')
        expect(model.headline).toBe('4 of 4 still standing')
        expect(model.waitingLine).toBeNull()
        expect(model.mayBeOutLine).toBeNull()
    })

    it('says after the week once every result is in', () => {
        const done = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '1-1']] }],
            entries: ['Aoife', 'Bríd', 'Ciarán', 'Dara'],
            picks: { Aoife: ['Arsenal'], Bríd: ['Arsenal'], Ciarán: ['Chelsea'], Dara: ['Everton'] },
        })
        const model = buildStandings(contextOf(done, afterWeek(1)), 30_000)

        expect(model.weekLabel).toBe('After Week 1')
        expect(model.headline).toBe('2 of 4 still standing')
        expect(model.waitingLine).toBeNull()
    })
})
