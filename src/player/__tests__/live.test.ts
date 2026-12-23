// Created by Claude driven by Eddie Long on 2026-12-23.

import { describe, expect, it } from 'vitest'

import type { LiveMatch } from '@/feeds/live'

import { IN_PLAY_WINDOW_MS, isInPlayWindow, liveInfoOf, liveLookupFor } from '../live'

const KICKOFF = new Date('2026-12-26T12:30:00Z')
const at = (minutes: number) => {
    return new Date(KICKOFF.getTime() + minutes * 60_000)
}

const scheduled = { externalId: 10, kickoffAt: KICKOFF, state: 'scheduled' as const, hasOverride: false }
const feedOf = (...matches: readonly LiveMatch[]) => {
    return new Map(matches.map((match) => {
        return [match.externalId, match] as const
    }))
}

describe('isInPlayWindow', () => {
    it('starts at kick-off and lasts a little over two hours, as a game does with half time', () => {
        expect(IN_PLAY_WINDOW_MS).toBe(125 * 60_000)
        expect(isInPlayWindow(KICKOFF, at(-1))).toBe(false)
        expect(isInPlayWindow(KICKOFF, at(0))).toBe(true)
        expect(isInPlayWindow(KICKOFF, at(124))).toBe(true)
        expect(isInPlayWindow(KICKOFF, at(125))).toBe(false)
    })
})

describe('liveInfoOf', () => {
    it('is the feed’s score while the game is on', () => {
        const feed = feedOf({ externalId: 10, phase: 'inPlay', score: { home: 1, away: 0 } })

        expect(liveInfoOf(scheduled, feed, at(60))).toEqual({
            score: { home: 1, away: 0 },
            isHalfTime: false,
            minute: null,
        })
    })

    it('says half time at half time', () => {
        const feed = feedOf({ externalId: 10, phase: 'halfTime', score: { home: 0, away: 1 } })

        expect(liveInfoOf(scheduled, feed, at(47))).toMatchObject({ isHalfTime: true, score: { home: 0, away: 1 } })
    })

    it('is live with no score when the feed is down, or does not have the game', () => {
        const none = { score: null, isHalfTime: false, minute: null }

        expect(liveInfoOf(scheduled, null, at(60))).toEqual(none)
        expect(liveInfoOf(scheduled, feedOf(), at(60))).toEqual(none)
    })

    it('is live with no score when the feed is behind and has not started the game', () => {
        const feed = feedOf({ externalId: 10, phase: 'notStarted', score: null })

        expect(liveInfoOf(scheduled, feed, at(5))).toEqual({ score: null, isHalfTime: false, minute: null })
    })

    it('is not live once the feed says the game is over, even inside the window', () => {
        const feed = feedOf({ externalId: 10, phase: 'over', score: { home: 2, away: 1 } })

        expect(liveInfoOf(scheduled, feed, at(110))).toBeNull()
    })

    it('is not live before kick-off or long after', () => {
        const feed = feedOf({ externalId: 10, phase: 'inPlay', score: { home: 1, away: 0 } })

        expect(liveInfoOf(scheduled, feed, at(-10))).toBeNull()
        expect(liveInfoOf(scheduled, feed, at(200))).toBeNull()
    })

    it('is not live when the game is already final, moved, or set by the organiser', () => {
        const feed = feedOf({ externalId: 10, phase: 'inPlay', score: { home: 1, away: 0 } })

        expect(liveInfoOf({ ...scheduled, state: 'finished' }, feed, at(60))).toBeNull()
        expect(liveInfoOf({ ...scheduled, state: 'postponed' }, feed, at(60))).toBeNull()
        expect(liveInfoOf({ ...scheduled, state: 'abandoned' }, feed, at(60))).toBeNull()
        expect(liveInfoOf({ ...scheduled, hasOverride: true }, feed, at(60))).toBeNull()
    })
})

describe('liveLookupFor', () => {
    const fixtureRow = (id: string, externalId: number, minutesAfterKickoff: number) => {
        return {
            id,
            externalId,
            kickoffAt: new Date(NOW.getTime() - minutesAfterKickoff * 60_000),
            state: 'scheduled' as const,
            overrideKind: null,
        }
    }
    const NOW = new Date('2026-12-26T14:00:00Z')
    const onAir = fixtureRow('on', 1, 60)
    const later = fixtureRow('later', 2, -120)
    const feed = new Map([[1, { externalId: 1, phase: 'inPlay' as const, score: { home: 2, away: 1 } }]])

    it('asks the feed once when a game might be on, and answers for each game', async () => {
        let calls = 0
        const lookup = await liveLookupFor([onAir, later], false, NOW, async () => {
            calls += 1
            return feed
        })

        expect(calls).toBe(1)
        expect(lookup?.('on')).toEqual({ score: { home: 2, away: 1 }, isHalfTime: false, minute: null })
        expect(lookup?.('later')).toBeNull()
        expect(lookup?.('nobody')).toBeNull()
    })

    it('never asks the feed when no game might be on, so it costs nothing the rest of the time', async () => {
        let calls = 0
        const lookup = await liveLookupFor([later, fixtureRow('done', 3, 300)], false, NOW, async () => {
            calls += 1
            return feed
        })

        expect(calls).toBe(0)
        expect(lookup).toBeUndefined()
    })

    it('leaves a demo alone, as its games run on its own clock', async () => {
        let calls = 0
        const lookup = await liveLookupFor([onAir], true, NOW, async () => {
            calls += 1
            return feed
        })

        expect(calls).toBe(0)
        expect(lookup).toBeUndefined()
    })

    it('still shows the game as live, with no score, when the feed is down', async () => {
        const lookup = await liveLookupFor([onAir], false, NOW, async () => {
            return null
        })

        expect(lookup?.('on')).toEqual({ score: null, isHalfTime: false, minute: null })
    })
})
