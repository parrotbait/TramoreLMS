// Created by Claude driven by Eddie Long on 2026-12-23.
//
// The “My run” card: one player's weeks so far, to share. It only holds weeks whose picks can be
// seen, so it never gives away a pick that can still be changed.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState } from '@/engine/testing/builder'
import type { ViewContext } from '@/view-models/context'

import type { ShareSettings } from '../models'
import { runImageModel } from '../run'

const settings: ShareSettings = {
    competitionName: 'Last Man Standing 2026/27',
    siteUrl: 'https://tramorelastmanstanding.ie/',
    prizeCents: 30_000,
    buybackFeeCents: 500,
}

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

// Week 1: Arsenal and Fulham win, so ann and cat are through and bob is out. Week 2: Chelsea win, and Everton lose.
const weeks = [
    { fixtures: [['Arsenal', 'Chelsea', '1-0'], ['Everton', 'Fulham', '0-1']] },
    { fixtures: [['Chelsea', 'Everton', '2-0'], ['Fulham', 'Arsenal', '0-1']] },
    { fixtures: [['Arsenal', 'Chelsea'], ['Everton', 'Fulham']] },
] as const
// dan also gets through both weeks, so ann is still standing, not the winner.
const state = buildState({
    weeks,
    entries: ['ann', 'bob', 'cat', 'dan'],
    picks: { ann: ['Arsenal', 'Chelsea'], bob: ['Chelsea'], cat: ['Fulham', 'Everton'], dan: ['Fulham', 'Chelsea'] },
})
// Without dan, ann is the only one left after Week 2, so she has won.
const soloState = buildState({
    weeks,
    entries: ['ann', 'bob', 'cat'],
    picks: { ann: ['Arsenal', 'Chelsea'], bob: ['Chelsea'], cat: ['Fulham', 'Everton'] },
})

describe('runImageModel', () => {
    it('is nothing before the first cut-off, as no pick can be seen yet', () => {
        expect(runImageModel(contextOf(state, beforeCutoff(1)), settings, 'ann')).toBeNull()
    })

    it('lists each week whose picks can be seen, with the team and how it went', () => {
        const model = runImageModel(contextOf(state, afterWeek(2)), settings, 'ann')

        expect(model?.weeks).toEqual([
            { week: 1, teamName: 'Arsenal', crestUrl: '/crests/arsenal.png', result: 'through' },
            { week: 2, teamName: 'Chelsea', crestUrl: null, result: 'through' },
        ])
    })

    it('leaves out a week that is still open for picks, so a pick that can change is not given away', () => {
        const model = runImageModel(contextOf(state, afterWeek(1)), settings, 'ann')

        expect(model?.weeks.map((week) => {
            return week.week
        })).toEqual([1])
    })

    it('says still standing, and how many weeks in a row', () => {
        const model = runImageModel(contextOf(state, afterWeek(2)), settings, 'ann')

        expect(model).toMatchObject({
            playerName: 'ann',
            headline: 'Still standing',
            subline: 'Survived 2 weeks in a row',
            isOut: false,
        })
    })

    it('says “1 week”, not “1 weeks”', () => {
        expect(runImageModel(contextOf(state, afterWeek(1)), settings, 'ann')?.subline).toBe('Survived 1 week in a row')
    })

    it('says out, kindly, with the week and how long they lasted', () => {
        const model = runImageModel(contextOf(state, afterWeek(1)), settings, 'bob')

        expect(model).toMatchObject({
            headline: 'Out in Week 1',
            subline: 'Blame the referee.',
            isOut: true,
        })
        expect(model?.weeks).toEqual([{ week: 1, teamName: 'Chelsea', crestUrl: null, result: 'out' }])
    })

    it('says how many weeks someone lasted before going out', () => {
        const model = runImageModel(contextOf(state, afterWeek(2)), settings, 'cat')

        expect(model?.headline).toBe('Out in Week 2')
        expect(model?.subline).toBe('Lasted 1 week. Blame the referee.')
    })

    it('says how many players are still standing, and gives the prize and the site', () => {
        const model = runImageModel(contextOf(state, afterWeek(2)), settings, 'ann')

        expect(model?.standingLine).toBe('2 of 4 still standing')
        expect(model?.footer).toBe('Prize €300.00 · tramorelastmanstanding.ie')
    })

    it('says winner for the last one standing', () => {
        const model = runImageModel(contextOf(soloState, afterWeek(2)), settings, 'ann')

        expect(model).toMatchObject({
            headline: 'Winner',
            subline: 'Last one standing, after 2 weeks',
            standingLine: '1 of 3 still standing',
            isOut: false,
        })
    })

    it('says what is still to come for someone whose first week has no result yet', () => {
        const noResult = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea'], ['Everton', 'Fulham']] }],
            entries: ['ann', 'bob'],
            picks: { ann: ['Arsenal'], bob: ['Everton'] },
        })
        const model = runImageModel(contextOf(noResult, afterWeek(1)), settings, 'ann')

        expect(model).toMatchObject({ headline: 'Still standing', subline: 'Waiting on this week’s result.' })
        expect(model?.weeks[0]?.result).toBe('pending')
    })
})
