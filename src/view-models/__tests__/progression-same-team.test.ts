// Created by Claude driven by Eddie Long on 2026-12-23.
//
// “Who else is on my team?”: each player's team in the latest week whose picks can be seen,
// and how many players are on each team.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState, withPicks } from '@/engine/testing/builder'

import type { ViewContext } from '../context'
import { buildProgression } from '../progression'
import type { ProgressionModel } from '../progression'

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
        crestOf: (teamId) => {
            return teamId === 'Arsenal' ? '/crests/arsenal.png' : null
        },
    }
}

function teamOf(model: ProgressionModel, entryId: string): string | null | undefined {
    return model.sections.flatMap((section) => {
        return section.rows
    }).find((row) => {
        return row.entryId === entryId
    })?.weekTeamName
}

// Week 1: Arsenal and Chelsea draw nothing: Arsenal win, Everton lose. Week 2 is still to play.
const state = withPicks(
    buildState({
        weeks: [
            { fixtures: [['Arsenal', 'Chelsea', '1-0'], ['Everton', 'Fulham', '0-1']] },
            { fixtures: [['Arsenal', 'Everton'], ['Chelsea', 'Fulham']] },
        ],
        entries: ['ann', 'bob', 'cat', 'dan', 'eve'],
        picks: { ann: ['Arsenal'], bob: ['Everton'], cat: ['Chelsea'], dan: ['Arsenal'] },
    }),
    [{ entryId: 'eve', week: 1, teamId: 'Arsenal', source: 'auto' }],
)

describe('same team', () => {
    const model = buildProgression(contextOf(state, afterWeek(1)))

    it('is about the latest week whose picks can be seen', () => {
        expect(model.sameTeam?.week).toBe(1)
    })

    it('counts the players on each team, busiest first, then by name', () => {
        expect(model.sameTeam?.teams).toEqual([
            { teamName: 'Arsenal', crestUrl: '/crests/arsenal.png', count: 3 },
            { teamName: 'Chelsea', crestUrl: null, count: 1 },
            { teamName: 'Everton', crestUrl: null, count: 1 },
        ])
    })

    it('says which team each player is on, an auto-pick included', () => {
        expect(teamOf(model, 'ann')).toBe('Arsenal')
        expect(teamOf(model, 'bob')).toBe('Everton')
        expect(teamOf(model, 'eve')).toBe('Arsenal')
    })

    it('counts players who have since gone out, as they were on that team that week', () => {
        const arsenal = model.sameTeam?.teams.find((team) => {
            return team.teamName === 'Arsenal'
        })

        expect(arsenal?.count).toBe(3)
    })

    it('moves on to the next week once its picks can be seen', () => {
        const later = buildProgression(contextOf(state, afterWeek(2)))

        expect(later.sameTeam?.week).toBe(2)
    })

    it('is not there before the first cut-off, when nobody’s pick can be seen', () => {
        const early = buildProgression(contextOf(state, beforeCutoff(1)))

        expect(early.sameTeam).toBeNull()
        expect(teamOf(early, 'ann')).toBeNull()
    })
})
