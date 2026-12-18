// Created by Claude driven by Eddie Long on 2026-12-18.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState, withPicks } from '@/engine/testing/builder'
import type { ViewContext } from '@/view-models/context'

import { picksClosedText, weekResultsText, weekStartText } from '../messages'
import type { ShareSettings } from '../models'

const settings: ShareSettings = {
    competitionName: 'Last Man Standing 2026/27',
    siteUrl: 'https://tramorelastmanstanding.ie/',
    prizeCents: 30_000,
    buybackFeeCents: 500,
}

const NAMES = ['Aoife', 'Bríd', 'Ciarán', 'Dara', 'Eoin']

function contextOf(state: GameState, now: Date): ViewContext {
    return {
        state,
        standings: computeStandings(state, now),
        now,
        nameOf: (entryId) => {
            return entryId
        },
        plMatchdayOf: (weekNumber) => {
            return weekNumber + 11
        },
        crestOf: () => {
            return null
        },
    }
}

// Week 1: Arsenal win, Chelsea lose, Everton and Fulham draw.
// Aoife and Bríd are through on Arsenal. Ciarán (Chelsea), Dara (Everton) and Eoin (auto-picked Fulham) are out.
const state = withPicks(
    buildState({
        weeks: [
            { fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '1-1']] },
            { fixtures: [['Arsenal', 'Everton'], ['Chelsea', 'Fulham']] },
        ],
        entries: NAMES,
        picks: { Aoife: ['Arsenal'], Bríd: ['Arsenal'], Ciarán: ['Chelsea'], Dara: ['Everton'] },
    }),
    [{ entryId: 'Eoin', week: 1, teamId: 'Fulham', source: 'auto' }],
)

function expectPlain(text: string | null) {
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u)
    for (const name of NAMES) {
        expect(text).not.toContain(name)
    }
}

describe('weekStartText', () => {
    const text = weekStartText(contextOf(state, beforeCutoff(2)), settings, 2)

    it('names the week, the matchday, how many are in and the cut-off', () => {
        expect(text).toContain('Week 2 is open (PL Matchday 13)')
        expect(text).toMatch(/2 still in\. Pick by \w{3} \d{1,2} \w{3}, \d{2}:\d{2}\./)
    })

    it('lists the games with Irish kick-off times, under the day', () => {
        expect(text).toMatch(/\n\w{3} \d{1,2} \w{3}\n\d{2}:\d{2} {2}Arsenal v Everton\n\d{2}:\d{2} {2}Chelsea v Fulham/)
    })

    it('shows the teams most of those still in have used up', () => {
        expect(text).toContain('Most used so far: Arsenal (2). No going back on those.')
    })

    it('mentions the buy-back in Week 2, and links to the pick page', () => {
        expect(text).toContain('Out in Week 1? Buy back in for €5.00 until')
        expect(text).toContain('Pick here: https://tramorelastmanstanding.ie/pick')
    })

    it('says nothing about used teams in Week 1, as nobody has used one yet', () => {
        expect(weekStartText(contextOf(state, beforeCutoff(1)), settings, 1)).not.toContain('Most used')
    })

    it('never names a player, and has no emojis', () => {
        expectPlain(text)
    })
})

describe('picksClosedText', () => {
    const text = picksClosedText(contextOf(state, afterWeek(1)), settings, 1)

    it('is not ready before the cut-off, because picks are hidden until then', () => {
        expect(picksClosedText(contextOf(state, beforeCutoff(1)), settings, 1)).toBeNull()
    })

    it('counts the picks and the auto-picks', () => {
        expect(text).toContain('Picks are in for Week 1 (PL Matchday 12)')
        expect(text).toContain('5 players picked.')
    })

    it('lists each team, busiest first, with who they play', () => {
        expect(text).toContain('2  Arsenal (v Chelsea)\n1  Chelsea (v Arsenal)\n1  Everton (v Fulham)\n1  Fulham (v Everton)')
    })

    it('teases the most popular team, the lone picks and the auto-picks', () => {
        expect(text).toContain('2 of you are on Arsenal. No pressure, Arsenal.')
        expect(text).toContain('Chelsea, Everton and Fulham have 1 player each. Brave, or they know something.')
        expect(text).toContain('The computer picked for 1 of you. It thanks you for your trust.')
    })

    it('praises everyone when there are no auto-picks', () => {
        const allPicked = withPicks(state, [{ entryId: 'Eoin', week: 1, teamId: 'Fulham', source: 'player' }])
        const allPickedText = picksClosedText(contextOf(allPicked, afterWeek(1)), settings, 1)

        expect(allPickedText).toContain('Everyone picked. No auto-picks. Very organised.')
    })

    it('names a single lone pick on its own', () => {
        const oneLone = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea'], ['Everton', 'Fulham']] }],
            entries: NAMES,
            picks: { Aoife: ['Arsenal'], Bríd: ['Arsenal'], Ciarán: ['Everton'], Dara: ['Everton'], Eoin: ['Fulham'] },
        })

        expect(picksClosedText(contextOf(oneLone, afterWeek(1)), settings, 1))
            .toContain('Only 1 player went for Fulham. Brave, or they know something.')
    })

    it('never names a player, and has no emojis', () => {
        expectPlain(text)
    })
})

describe('weekResultsText', () => {
    const text = weekResultsText(contextOf(state, afterWeek(1)), settings, 1)

    it('is not ready until the week has finished', () => {
        expect(weekResultsText(contextOf(state, beforeCutoff(1)), settings, 1)).toBeNull()
    })

    it('counts who got through and who went out', () => {
        expect(text).toContain('Week 1 results (PL Matchday 12)')
        expect(text).toContain('2 through, 3 out.')
        expect(text).toContain('2 of 5 still standing.')
    })

    it('says which teams knocked people out, and how', () => {
        expect(text).toContain('Who did the damage:')
        expect(text).toContain('Chelsea lost 0–2 to Arsenal: 1 out')
        expect(text).toContain('Everton drew 1–1 with Fulham: 1 out')
        expect(text).toContain('Fulham drew 1–1 with Everton: 1 out')
    })

    it('mentions the buy-back after Week 1, and links to the standings', () => {
        expect(text).toContain('Out in Week 1? Buy back in for €5.00 until')
        expect(text).toContain('Standings: https://tramorelastmanstanding.ie/standings')
    })

    it('calls out a winning pick that few players made', () => {
        const loneState = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '3-1']] }],
            entries: NAMES,
            picks: { Aoife: ['Arsenal'], Bríd: ['Arsenal'], Ciarán: ['Arsenal'], Dara: ['Everton'], Eoin: ['Chelsea'] },
        })

        expect(weekResultsText(contextOf(loneState, afterWeek(1)), settings, 1))
            .toContain('Best pick: Everton. Only 1 player picked them, and they won. Fair play.')
    })

    it('says everyone stays in when everyone still in went out together (rule 6)', () => {
        const allOut = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '1-1']] }],
            entries: ['Aoife', 'Bríd'],
            picks: { Aoife: ['Chelsea'], Bríd: ['Everton'] },
        })
        const allOutText = weekResultsText(contextOf(allOut, afterWeek(1)), settings, 1)

        expect(allOutText).toContain('2 through, 0 out.')
        expect(allOutText).toContain('Everyone still in lost, so everyone stays in. We go again.')
    })

    it('never names a player, and has no emojis', () => {
        expectPlain(text)
    })
})
