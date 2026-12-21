// Created by Claude driven by Eddie Long on 2026-11-04.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState } from '@/engine/testing/builder'
import type { ViewContext } from '@/view-models/context'

import { NAMES_SHOWN_UP_TO, fixturesImageModel, picksImageModel, reminderText, shortTeamName, statusImageModel } from '../models'
import type { ShareSettings } from '../models'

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
            return weekNumber + 11
        },
        crestOf: () => {
            return null
        },
    }
}

const state = buildState({
    weeks: [
        { fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '1-1']] },
        { fixtures: [['Arsenal', 'Everton'], ['Chelsea', 'Fulham']] },
    ],
    entries: ['Aoife', 'Bríd', 'Ciarán', 'Dara'],
    picks: { Aoife: ['Arsenal', 'Everton'], Bríd: ['Arsenal'], Ciarán: ['Chelsea'], Dara: ['Everton'] },
})

describe('reminderText (Decision 11)', () => {
    const text = reminderText(contextOf(state, beforeCutoff(2)), settings, 2)

    it('shows the week, matchday and cut-off', () => {
        expect(text).toContain('Week 2 (PL Matchday 13)')
        expect(text).toMatch(/Cut-off: \w{3} \d{1,2} \w{3}, \d{2}:\d{2}/)
    })

    it('counts who is in and who has not picked, without naming anyone', () => {
        expect(text).toContain('2 still in · 1 haven’t picked yet')
        for (const name of ['Aoife', 'Bríd', 'Ciarán', 'Dara']) {
            expect(text).not.toContain(name)
        }
    })

    it('links to the pick page and the rules', () => {
        expect(text).toContain('Pick here 👉 https://tramorelastmanstanding.ie/pick')
        expect(text).toContain('Rules: https://tramorelastmanstanding.ie/rules')
    })

    it('mentions the buy-back before the Week 2 cut-off', () => {
        expect(text).toContain('Out in Week 1? Buy back in for €5.00 until')
    })

    it('does not mention the buy-back in Week 1', () => {
        expect(reminderText(contextOf(state, beforeCutoff(1)), settings, 1)).not.toContain('Buy back')
    })
})

describe('statusImageModel (Decision 16)', () => {
    const model = statusImageModel(contextOf(state, afterWeek(1)), settings, 1)

    it('counts who is still in, for the headline and the wall of dots', () => {
        expect(model.headline).toBe('2 of 4 still standing')
        expect(model.dots).toEqual({ stillIn: 2, outThisWeek: 2, outEarlier: 0 })
    })

    it('groups who went out this week by their team, with the result, and no names', () => {
        expect(model.outByTeam).toEqual([
            { teamName: 'Chelsea', crestUrl: null, result: 'lost 0–2 to Arsenal', count: 1 },
            { teamName: 'Everton', crestUrl: null, result: 'drew 1–1 with Fulham', count: 1 },
        ])
        expect(JSON.stringify(model.outByTeam)).not.toContain('Ciarán')
    })

    it('shows the week, the prize, the next cut-off and the site', () => {
        expect(model.subtitle).toBe('After Week 1 · PL Matchday 12')
        expect(model.footer).toMatch(/^Prize €300\.00 · Next cut-off .+ · tramorelastmanstanding\.ie$/)
    })

    it('counts earlier eliminations apart from this week’s', () => {
        const later = buildState({
            weeks: [
                { fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '1-1']] },
                { fixtures: [['Arsenal', 'Everton', '1-0'], ['Chelsea', 'Fulham', '2-0']] },
            ],
            entries: ['Aoife', 'Bríd', 'Ciarán', 'Dara'],
            picks: { Aoife: ['Arsenal', 'Chelsea'], Bríd: ['Arsenal', 'Fulham'], Ciarán: ['Chelsea'], Dara: ['Everton'] },
        })
        const afterTwo = statusImageModel(contextOf(later, afterWeek(2)), settings, 2)

        expect(afterTwo.dots).toEqual({ stillIn: 1, outThisWeek: 1, outEarlier: 2 })
        expect(afterTwo.outByTeam).toEqual([{ teamName: 'Fulham', crestUrl: null, result: 'lost 0–2 to Chelsea', count: 1 }])
    })

    it('counts losers as out while the week is still being played, once anyone is through', () => {
        const partWay = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham']] }],
            entries: ['Aoife', 'Bríd', 'Ciarán', 'Dara'],
            picks: { Aoife: ['Arsenal'], Bríd: ['Arsenal'], Ciarán: ['Chelsea'], Dara: ['Everton'] },
        })
        const soFar = statusImageModel(contextOf(partWay, afterWeek(1)), settings, 1)

        expect(soFar.subtitle).toBe('Week 1 so far · PL Matchday 12')
        expect(soFar.headline).toBe('3 of 4 still standing')
        expect(soFar.dots).toEqual({ stillIn: 3, outThisWeek: 1, outEarlier: 0 })
        expect(soFar.outByTeam).toEqual([{ teamName: 'Chelsea', crestUrl: null, result: 'lost 0–2 to Arsenal', count: 1 }])
    })

    it('lists the names still in once only a few are left, alphabetically', () => {
        expect(model.stillInNames).toEqual(['Aoife', 'Bríd'])
    })

    it('leaves the names out while the field is big', () => {
        const names = Array.from({ length: NAMES_SHOWN_UP_TO + 1 }, (_, index) => {
            return `p${index}`
        })
        const big = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea', '1-0']] }],
            entries: names,
            picks: Object.fromEntries(names.map((name) => {
                return [name, ['Arsenal']]
            })),
        })
        const bigModel = statusImageModel(contextOf(big, afterWeek(1)), settings, 1)

        expect(bigModel.stillInNames).toBeNull()
        expect(bigModel.headline).toBe(`${NAMES_SHOWN_UP_TO + 1} of ${NAMES_SHOWN_UP_TO + 1} still standing`)
    })
})

describe('picksImageModel', () => {
    it('stays empty before the cut-off', () => {
        const model = picksImageModel(contextOf(state, beforeCutoff(1)), settings, 1)
        expect(model).toMatchObject({ isRevealed: false, teams: [] })
    })

    it('counts players per team after the cut-off, busiest first, with no names', () => {
        const model = picksImageModel(contextOf(state, afterWeek(1)), settings, 1)
        expect(model.teams.map((team) => {
            return [team.teamName, team.count]
        })).toEqual([['Arsenal', 2], ['Chelsea', 1], ['Everton', 1]])
        expect(model.total).toBe(4)
        expect(JSON.stringify(model)).not.toContain('Aoife')
    })
})

describe('fixturesImageModel', () => {
    it('groups the week’s games by Irish day, in kick-off order, with the cut-off', () => {
        const model = fixturesImageModel(contextOf(state, beforeCutoff(2)), settings, 2)

        expect(model.subtitle).toBe('Week 2 games · PL Matchday 13')
        expect(model.headline).toMatch(/^Pick by \w{3} \d{1,2} \w{3}, \d{2}:\d{2}$/)
        expect(model.days).toHaveLength(1)
        expect(model.days[0]?.label).toMatch(/^\w{3} \d{1,2} \w{3}$/)
        expect(model.days[0]?.games.map((game) => {
            return [game.home.name, game.away.name]
        })).toEqual([['Arsenal', 'Everton'], ['Chelsea', 'Fulham']])
        expect(model.days[0]?.games[0]?.middle).toMatch(/^\d{2}:\d{2}$/)
    })

    it('shows the score instead of the time once a game is played', () => {
        const model = fixturesImageModel(contextOf(state, afterWeek(1)), settings, 1)

        expect(model.days[0]?.games.map((game) => {
            return game.middle
        })).toEqual(['2–0', '1–1'])
    })
})

describe('shortTeamName', () => {
    it('uses the short names people say, so a row fits', () => {
        expect(shortTeamName('Brighton & Hove Albion')).toBe('Brighton')
        expect(shortTeamName('Manchester City')).toBe('Man City')
        expect(shortTeamName('Manchester United')).toBe('Man Utd')
        expect(shortTeamName('Tottenham Hotspur')).toBe('Spurs')
        expect(shortTeamName('Nottingham Forest')).toBe('Nott’m Forest')
        expect(shortTeamName('Wolverhampton Wanderers')).toBe('Wolves')
        expect(shortTeamName('Newcastle United')).toBe('Newcastle')
        expect(shortTeamName('Hull City')).toBe('Hull')
    })

    it('keeps any other name as it is', () => {
        expect(shortTeamName('Arsenal')).toBe('Arsenal')
        expect(shortTeamName('Crystal Palace')).toBe('Crystal Palace')
    })
})
