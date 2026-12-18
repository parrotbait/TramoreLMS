// Created by Claude driven by Eddie Long on 2026-10-31.
//
// football-data.org, the primary feed (Decision 3).
// https://www.football-data.org/documentation/api

import { z } from 'zod'

import { canonicalTeamName } from './team-names'
import type { FeedMatch, FeedStatus } from './types'

const API_BASE = 'https://api.football-data.org/v4'

const teamSchema = z.object({
    id: z.number().int().nullable().optional(),
    name: z.string().nullable(),
    crest: z.string().nullable().optional(),
})

const matchSchema = z.object({
    id: z.number().int(),
    matchday: z.number().int().nullable(),
    utcDate: z.string(),
    status: z.string(),
    homeTeam: teamSchema,
    awayTeam: teamSchema,
    score: z.object({
        fullTime: z.object({
            home: z.number().int().nullable(),
            away: z.number().int().nullable(),
        }),
    }),
})

const responseSchema = z.object({ matches: z.array(matchSchema) })

export type FootballDataResponse = z.input<typeof responseSchema>

/**
 * football-data.org statuses:
 * SCHEDULED and TIMED (not played), IN_PLAY and PAUSED (playing),
 * FINISHED and AWARDED (result), POSTPONED, CANCELLED, SUSPENDED (stopped).
 */
export function mapFootballDataStatus(status: string): FeedStatus {
    switch (status) {
        case 'IN_PLAY':
        case 'PAUSED':
        case 'LIVE':
            return 'inPlay'
        case 'FINISHED':
        case 'AWARDED':
            return 'finished'
        case 'POSTPONED':
            return 'postponed'
        case 'CANCELLED':
            return 'cancelled'
        case 'SUSPENDED':
            return 'abandoned'
        default:
            return 'scheduled'
    }
}

/** Parses a /competitions/PL/matches response. Matches without both teams are skipped. */
export function parseFootballData(body: unknown): readonly FeedMatch[] {
    const parsed = responseSchema.parse(body)

    return parsed.matches.flatMap((match): FeedMatch[] => {
        const homeName = match.homeTeam.name
        const awayName = match.awayTeam.name
        if (homeName === null || awayName === null) {
            return []
        }

        const status = mapFootballDataStatus(match.status)
        const { home, away } = match.score.fullTime
        const score = status === 'finished' && home !== null && away !== null ? { home, away } : null

        return [{
            externalId: match.id,
            matchday: match.matchday,
            kickoffAt: new Date(match.utcDate),
            status,
            home: { name: canonicalTeamName(homeName), crestUrl: match.homeTeam.crest ?? null },
            away: { name: canonicalTeamName(awayName), crestUrl: match.awayTeam.crest ?? null },
            score,
        }]
    })
}

/** How long to wait for the feed. A hung call must not use up the whole 60 seconds the tick has. */
export const FEED_TIMEOUT_MS = 15_000

export async function fetchFootballData(
    token: string,
    season: number,
    fetchImpl: typeof fetch = fetch,
): Promise<readonly FeedMatch[]> {
    const response = await fetchImpl(`${API_BASE}/competitions/PL/matches?season=${season}`, {
        headers: { 'X-Auth-Token': token },
        cache: 'no-store',
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
    })
    if (!response.ok) {
        throw new Error(`football-data.org returned ${response.status} ${response.statusText}`)
    }

    return parseFootballData(await response.json())
}

const standingsSchema = z.object({
    standings: z.array(z.object({
        type: z.string(),
        table: z.array(z.object({
            position: z.number().int(),
            team: z.object({ name: z.string().nullable() }),
            playedGames: z.number().int(),
            points: z.number().int(),
        })),
    })),
})

export type FootballDataStandingsResponse = z.input<typeof standingsSchema>

/** One club in the league table, as football-data.org has it, points deductions included. */
export interface FeedStanding {
    /** Our club name (Decision 8). */
    readonly name: string
    readonly position: number
    readonly played: number
    readonly points: number
}

/** Parses a /competitions/PL/standings response. Only the overall table, not home or away. */
export function parseFootballDataStandings(body: unknown): readonly FeedStanding[] {
    const total = standingsSchema.parse(body).standings.find((standing) => {
        return standing.type === 'TOTAL'
    })

    return (total?.table ?? []).flatMap((row): FeedStanding[] => {
        if (row.team.name === null) {
            return []
        }

        return [{
            name: canonicalTeamName(row.team.name),
            position: row.position,
            played: row.playedGames,
            points: row.points,
        }]
    })
}

export async function fetchFootballDataStandings(
    token: string,
    season: number,
    fetchImpl: typeof fetch = fetch,
): Promise<readonly FeedStanding[]> {
    const response = await fetchImpl(`${API_BASE}/competitions/PL/standings?season=${season}`, {
        headers: { 'X-Auth-Token': token },
        cache: 'no-store',
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
    })
    if (!response.ok) {
        throw new Error(`football-data.org returned ${response.status} ${response.statusText}`)
    }

    return parseFootballDataStandings(await response.json())
}
