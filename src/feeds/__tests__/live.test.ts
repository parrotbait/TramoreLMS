// Created by Claude driven by Eddie Long on 2026-12-23.

import { describe, expect, it } from 'vitest'

import { fetchLiveMatches, parseLiveMatches } from '../live'

// Shaped like a real /competitions/PL/matches response. Only the fields used are kept.
const body = {
    matches: [
        { id: 1, status: 'IN_PLAY', score: { fullTime: { home: 1, away: 0 } } },
        { id: 2, status: 'PAUSED', score: { fullTime: { home: 0, away: 0 } } },
        { id: 3, status: 'FINISHED', score: { fullTime: { home: 2, away: 2 } } },
        { id: 4, status: 'TIMED', score: { fullTime: { home: null, away: null } } },
        { id: 5, status: 'IN_PLAY', score: { fullTime: { home: null, away: null } } },
        { id: 6, status: 'POSTPONED', score: { fullTime: { home: null, away: null } } },
        { id: 7, status: 'SUSPENDED', score: { fullTime: { home: 1, away: 1 } } },
    ],
}

describe('parseLiveMatches', () => {
    const matches = parseLiveMatches(body)
    const byId = new Map(matches.map((match) => {
        return [match.externalId, match] as const
    }))

    it('reads the score and whether the game is on', () => {
        expect(byId.get(1)).toEqual({ externalId: 1, phase: 'inPlay', score: { home: 1, away: 0 } })
    })

    it('says half time when the game is paused', () => {
        expect(byId.get(2)).toEqual({ externalId: 2, phase: 'halfTime', score: { home: 0, away: 0 } })
    })

    it('says a game that has finished, been moved or been stopped is over', () => {
        expect(byId.get(3)?.phase).toBe('over')
        expect(byId.get(6)?.phase).toBe('over')
        expect(byId.get(7)?.phase).toBe('over')
    })

    it('says a game the feed has not started yet has not started, with no score', () => {
        expect(byId.get(4)).toEqual({ externalId: 4, phase: 'notStarted', score: null })
    })

    it('gives no score when the feed has not got one yet, even for a game that is on', () => {
        expect(byId.get(5)).toEqual({ externalId: 5, phase: 'inPlay', score: null })
    })

    it('refuses something that is not a match list', () => {
        expect(() => parseLiveMatches({ nope: true })).toThrow()
    })
})

describe('fetchLiveMatches', () => {
    it('asks for the days around now, with the token and a timeout', async () => {
        const calls: { url: string; init: RequestInit | undefined }[] = []
        const impl = (async (url: string | URL | Request, init?: RequestInit) => {
            calls.push({ url: String(url), init })
            return new Response(JSON.stringify(body))
        }) as typeof fetch

        const matches = await fetchLiveMatches('token', '2026-12-25', '2026-12-27', impl)

        expect(calls[0]?.url).toBe('https://api.football-data.org/v4/competitions/PL/matches?dateFrom=2026-12-25&dateTo=2026-12-27')
        expect(new Headers(calls[0]?.init?.headers).get('x-auth-token')).toBe('token')
        expect(calls[0]?.init?.signal).toBeInstanceOf(AbortSignal)
        expect(matches).toHaveLength(7)
    })

    it('fails loudly when the feed says no', async () => {
        const impl = (async () => {
            return new Response('', { status: 429, statusText: 'Too Many Requests' })
        }) as typeof fetch

        await expect(fetchLiveMatches('token', '2026-12-25', '2026-12-27', impl)).rejects.toThrow('429')
    })
})
