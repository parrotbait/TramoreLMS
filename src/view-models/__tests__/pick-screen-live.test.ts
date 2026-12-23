// Created by Claude driven by Eddie Long on 2026-12-23.
//
// The live strip on the pick screen, and the LIVE label on each game, while games are being played.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState } from '@/engine/testing/builder'

import type { LiveInfo, ViewContext } from '../context'
import { buildPickScreen } from '../pick-screen'

// Week 1 is Arsenal v Chelsea and Everton v Fulham. ann picked Arsenal (at home). bob picked Chelsea (away).
const state = buildState({
    weeks: [{ fixtures: [['Arsenal', 'Chelsea'], ['Everton', 'Fulham']] }],
    entries: ['ann', 'bob'],
    picks: { ann: ['Arsenal'], bob: ['Chelsea'] },
})

const ARSENAL_GAME = 'w1-Arsenal-Chelsea'
const EVERTON_GAME = 'w1-Everton-Fulham'

function contextOf(game: GameState, now: Date, liveOf?: ViewContext['liveOf']): ViewContext {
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
        ...(liveOf === undefined ? {} : { liveOf }),
    }
}

function liveWith(live: Readonly<Record<string, LiveInfo>>): ViewContext['liveOf'] {
    return (fixtureId) => {
        return live[fixtureId] ?? null
    }
}

const score = (home: number, away: number): LiveInfo => {
    return { score: { home, away }, isHalfTime: false, minute: null }
}

function fixtureOf(model: ReturnType<typeof buildPickScreen>, id: string) {
    return model.fixtures.find((fixture) => {
        return fixture.id === id
    })
}

describe('the live strip', () => {
    it('says how the player’s team is doing, with the score', () => {
        const context = contextOf(state, afterWeek(1), liveWith({ [ARSENAL_GAME]: score(1, 0) }))

        const model = buildPickScreen(context, 'ann', 1)

        expect(model.liveStrip).toEqual({
            mood: 'winning',
            label: 'LIVE',
            teamName: 'Arsenal',
            crestUrl: null,
            scoreLine: 'Arsenal 1–0 Chelsea',
            text: 'You’re winning.',
        })
    })

    it('reads the score from the player’s side when their team is away', () => {
        const context = contextOf(state, afterWeek(1), liveWith({ [ARSENAL_GAME]: score(1, 0) }))

        const model = buildPickScreen(context, 'bob', 1)

        expect(model.liveStrip).toMatchObject({
            mood: 'losing',
            teamName: 'Chelsea',
            scoreLine: 'Arsenal 1–0 Chelsea',
            text: 'Losing. You need 2 goals.',
        })
    })

    it('says level when it is level, without saying that a draw is out', () => {
        const context = contextOf(state, afterWeek(1), liveWith({ [ARSENAL_GAME]: score(1, 1) }))

        const strip = buildPickScreen(context, 'ann', 1).liveStrip

        expect(strip).toMatchObject({ mood: 'level', text: 'Level. You need a goal.' })
        expect(strip?.text).not.toContain('out')
    })

    it('says half time at half time', () => {
        const half = { score: { home: 0, away: 0 }, isHalfTime: true, minute: null }
        const context = contextOf(state, afterWeek(1), liveWith({ [ARSENAL_GAME]: half }))

        expect(buildPickScreen(context, 'ann', 1).liveStrip?.label).toBe('Half time')
    })

    it('says the game is on when there is no score yet', () => {
        const none = { score: null, isHalfTime: false, minute: null }
        const context = contextOf(state, afterWeek(1), liveWith({ [ARSENAL_GAME]: none }))

        expect(buildPickScreen(context, 'ann', 1).liveStrip).toEqual({
            mood: null,
            label: 'LIVE',
            teamName: 'Arsenal',
            crestUrl: null,
            scoreLine: null,
            text: 'Your game is on.',
        })
    })

    it('is not there when the player’s game is not on, even if another game is', () => {
        const context = contextOf(state, afterWeek(1), liveWith({ [EVERTON_GAME]: score(0, 0) }))

        expect(buildPickScreen(context, 'ann', 1).liveStrip).toBeNull()
    })

    it('is not there when nothing is live, or while picks are still open', () => {
        expect(buildPickScreen(contextOf(state, afterWeek(1)), 'ann', 1).liveStrip).toBeNull()
        expect(buildPickScreen(contextOf(state, beforeCutoff(1), liveWith({})), 'ann', 1).liveStrip).toBeNull()
    })
})

describe('the live label on each game', () => {
    const context = contextOf(
        state,
        afterWeek(1),
        liveWith({ [ARSENAL_GAME]: score(2, 1), [EVERTON_GAME]: score(0, 0) }),
    )
    const model = buildPickScreen(context, 'ann', 1)

    it('shows LIVE and the score, and how the player is doing on their own game', () => {
        expect(fixtureOf(model, ARSENAL_GAME)).toMatchObject({
            scoreLabel: '2–1',
            live: { label: 'LIVE', pick: { mood: 'winning', badge: 'Winning' } },
        })
    })

    it('shows LIVE and the score on other games, with no verdict', () => {
        expect(fixtureOf(model, EVERTON_GAME)).toMatchObject({
            scoreLabel: '0–0',
            live: { label: 'LIVE', pick: null },
        })
    })

    it('names the verdict in words: Winning, Level, Losing', () => {
        const badge = (home: number, away: number, entry: string) => {
            const live = contextOf(state, afterWeek(1), liveWith({ [ARSENAL_GAME]: score(home, away) }))
            return fixtureOf(buildPickScreen(live, entry, 1), ARSENAL_GAME)?.live?.pick?.badge
        }

        expect(badge(1, 0, 'ann')).toBe('Winning')
        expect(badge(1, 1, 'ann')).toBe('Level')
        expect(badge(0, 1, 'ann')).toBe('Losing')
    })

    it('leaves games that are not on alone', () => {
        const quiet = buildPickScreen(contextOf(state, afterWeek(1), liveWith({ [ARSENAL_GAME]: score(1, 0) })), 'ann', 1)

        expect(fixtureOf(quiet, EVERTON_GAME)).toMatchObject({ live: null, scoreLabel: null })
    })
})
