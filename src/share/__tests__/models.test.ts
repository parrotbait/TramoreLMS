// Created by Claude driven by Eddie Long on 2026-11-04.

import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState } from '@/engine/testing/builder'
import type { ViewContext } from '@/view-models/context'

import { fixturesImageModel, picksImageModel, reminderText, shortTeamName, statusImageModel } from '../models'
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

    it('lists who is still in by name, alphabetically', () => {
        expect(model.stillIn).toEqual(['Aoife', 'Bríd'])
        expect(model.headline).toBe('2 of 4 still standing')
    })

    it('lists who went out this week, with their team and the score', () => {
        expect(model.outThisWeek).toEqual([
            { name: 'Ciarán', teamName: 'Chelsea', scoreLabel: '2–0' },
            { name: 'Dara', teamName: 'Everton', scoreLabel: '1–1' },
        ])
    })

    it('shows the week, the prize, the next cut-off and the site', () => {
        expect(model.subtitle).toBe('After Week 1 · PL Matchday 12')
        expect(model.footer).toMatch(/^Prize €300\.00 · Next cut-off .+ · tramorelastmanstanding\.ie$/)
    })

    it('counts earlier eliminations instead of naming them', () => {
        const later = buildState({
            weeks: [
                { fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '1-1']] },
                { fixtures: [['Arsenal', 'Everton', '1-0'], ['Chelsea', 'Fulham', '2-0']] },
            ],
            entries: ['Aoife', 'Bríd', 'Ciarán', 'Dara'],
            picks: { Aoife: ['Arsenal', 'Chelsea'], Bríd: ['Arsenal', 'Fulham'], Ciarán: ['Chelsea'], Dara: ['Everton'] },
        })
        const afterTwo = statusImageModel(contextOf(later, afterWeek(2)), settings, 2)
        expect(afterTwo.outEarlier).toBe(2)
        expect(afterTwo.outThisWeek?.map((player) => {
            return player.name
        })).toEqual(['Bríd'])
    })

    it('shows counts only for a very big field', () => {
        const names = Array.from({ length: 151 }, (_, index) => {
            return `p${index}`
        })
        const big = buildState({
            weeks: [{ fixtures: [['Arsenal', 'Chelsea', '1-0']] }],
            entries: names,
            picks: Object.fromEntries(names.map((name) => {
                return [name, ['Arsenal']]
            })),
        })
        const model151 = statusImageModel(contextOf(big, afterWeek(1)), settings, 1)
        expect(model151.stillIn).toBeNull()
        expect(model151.headline).toBe('151 of 151 still standing')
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
