// Created by Claude driven by Eddie Long on 2026-12-18.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import { beforeCutoff, buildState } from '@/engine/testing/builder'

import type { TeamStanding, ViewContext } from '../context'
import { buildPickScreen } from '../pick-screen'

const state = buildState({
    weeks: [{ fixtures: [['Arsenal', 'Chelsea'], ['Everton', 'Fulham']] }],
    entries: ['ann'],
})

function contextOf(standingOf?: (teamId: string) => TeamStanding | null): ViewContext {
    const now = beforeCutoff(1)
    return {
        state,
        standings: computeStandings(state, now),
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
        ...(standingOf === undefined ? {} : { standingOf }),
    }
}

function teamsOf(context: ViewContext) {
    return buildPickScreen(context, 'ann', 1).days.flatMap((day) => {
        return day.fixtures.flatMap((fixture) => {
            return [fixture.home, fixture.away]
        })
    })
}

describe('league position and form on the pick screen', () => {
    it('puts each club’s position and form on its button, oldest result first', () => {
        const table: Record<string, TeamStanding> = {
            Arsenal: { position: 1, form: ['W', 'W', 'D', 'W', 'L'] },
            Chelsea: { position: 7, form: ['L', 'D'] },
        }
        const teams = teamsOf(contextOf((teamId) => {
            return table[teamId] ?? null
        }))

        expect(teams.find((team) => {
            return team.name === 'Arsenal'
        })).toMatchObject({ position: 1, form: ['W', 'W', 'D', 'W', 'L'] })
        expect(teams.find((team) => {
            return team.name === 'Chelsea'
        })).toMatchObject({ position: 7, form: ['L', 'D'] })
        expect(teams.find((team) => {
            return team.name === 'Everton'
        })).toMatchObject({ position: null, form: [] })
    })

    it('shows nothing extra when there is no table yet', () => {
        for (const team of teamsOf(contextOf())) {
            expect(team).toMatchObject({ position: null, form: [] })
        }
    })
})
