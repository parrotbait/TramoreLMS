// Created by Claude driven by Eddie Long on 2026-12-18.

import { describe, expect, it } from 'vitest'

import { fetchFootballDataStandings, parseFootballDataStandings } from '../football-data'
import type { FootballDataStandingsResponse } from '../football-data'
import { formOf } from '../form'
import type { FeedMatch } from '../types'

// Shaped like a real /competitions/PL/standings response. The home and away tables are left out.
const standings: FootballDataStandingsResponse = {
    standings: [
        {
            type: 'TOTAL',
            table: [
                { position: 1, team: { name: 'Arsenal FC' }, playedGames: 15, points: 36 },
                { position: 2, team: { name: 'Manchester City FC' }, playedGames: 15, points: 33 },
                { position: 3, team: { name: 'AFC Bournemouth' }, playedGames: 15, points: 30 },
            ],
        },
        {
            type: 'HOME',
            table: [{ position: 1, team: { name: 'Chelsea FC' }, playedGames: 8, points: 20 }],
        },
    ],
}

describe('parseFootballDataStandings', () => {
    it('reads the overall table, with our club names', () => {
        expect(parseFootballDataStandings(standings)).toEqual([
            { name: 'Arsenal', position: 1, played: 15, points: 36 },
            { name: 'Manchester City', position: 2, played: 15, points: 33 },
            { name: 'Bournemouth', position: 3, played: 15, points: 30 },
        ])
    })

    it('gives nothing when there is no overall table yet', () => {
        expect(parseFootballDataStandings({ standings: [] })).toEqual([])
    })
})

describe('fetchFootballDataStandings', () => {
    it('asks for the season’s table, with a timeout', async () => {
        const calls: { url: string; init: RequestInit | undefined }[] = []
        const impl = (async (url: string | URL | Request, init?: RequestInit) => {
            calls.push({ url: String(url), init })
            return new Response(JSON.stringify(standings))
        }) as typeof fetch

        const table = await fetchFootballDataStandings('token', 2026, impl)

        expect(calls[0]?.url).toBe('https://api.football-data.org/v4/competitions/PL/standings?season=2026')
        expect(new Headers(calls[0]?.init?.headers).get('x-auth-token')).toBe('token')
        expect(calls[0]?.init?.signal).toBeInstanceOf(AbortSignal)
        expect(table).toHaveLength(3)
    })

    it('fails loudly when the feed says no', async () => {
        const impl = (async () => {
            return new Response('', { status: 429, statusText: 'Too Many Requests' })
        }) as typeof fetch

        await expect(fetchFootballDataStandings('token', 2026, impl)).rejects.toThrow('429')
    })
})

function match(day: number, home: string, away: string, score: string | null, status: FeedMatch['status'] = 'finished'): FeedMatch {
    const [homeGoals, awayGoals] = score === null ? [0, 0] : score.split('-').map(Number)
    return {
        externalId: day,
        matchday: day,
        kickoffAt: new Date(Date.UTC(2026, 10, day, 15)),
        status,
        home: { name: home, crestUrl: null },
        away: { name: away, crestUrl: null },
        score: score === null ? null : { home: homeGoals ?? 0, away: awayGoals ?? 0 },
    }
}

describe('formOf', () => {
    const season = [
        match(6, 'Arsenal', 'Chelsea', '0-1'),
        match(1, 'Arsenal', 'Everton', '2-0'),
        match(2, 'Fulham', 'Arsenal', '1-1'),
        match(3, 'Arsenal', 'Leeds', '3-1'),
        match(4, 'Spurs', 'Arsenal', '2-0'),
        match(5, 'Arsenal', 'Wolves', '4-0'),
        match(7, 'Arsenal', 'Hull', null, 'scheduled'),
        match(8, 'Brighton', 'Arsenal', null, 'postponed'),
    ]

    it('gives the last 5 results, oldest first, from either side of the fixture', () => {
        expect(formOf(season, 'Arsenal')).toEqual(['D', 'W', 'L', 'W', 'L'])
    })

    it('skips games not played yet', () => {
        expect(formOf(season, 'Hull')).toEqual([])
    })

    it('gives fewer than 5 early in the season', () => {
        expect(formOf(season, 'Chelsea')).toEqual(['W'])
    })
})
