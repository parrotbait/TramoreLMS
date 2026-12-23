// Created by Claude driven by Eddie Long on 2026-12-10.

import { describe, expect, it } from 'vitest'

import type { ProgressionCell, ProgressionRow, ProgressionWeek } from '../progression'
import { detailsOf, detailsText, runOf } from '../progression-details'

const weeks: readonly ProgressionWeek[] = [
    { number: 1, plMatchday: 12, survivorsAfter: 20 },
    { number: 2, plMatchday: 13, survivorsAfter: 12 },
    { number: 3, plMatchday: 14, survivorsAfter: null },
]

function weekAt(index: number): ProgressionWeek {
    const week = weeks[index]
    if (week === undefined) {
        throw new Error(`No week at ${index}`)
    }

    return week
}

function pick(overrides: Partial<Extract<ProgressionCell, { kind: 'pick' }>> = {}): ProgressionCell {
    return {
        kind: 'pick',
        teamName: 'Arsenal',
        crestUrl: null,
        outcome: 'through',
        auto: false,
        reinstated: false,
        override: false,
        boughtBack: false,
        matchLabel: 'Arsenal v Chelsea 2–0',
        ...overrides,
    }
}

function row(cells: readonly ProgressionCell[]): ProgressionRow {
    return { entryId: 'sean', name: 'Seán', weekTeamName: null, isWinner: false, isProvisionallyOut: false, cells }
}

describe('detailsOf', () => {
    it('says who, which week, the team, the game and the result', () => {
        const details = detailsOf(row([pick()]), weekAt(0), pick())

        expect(details).toMatchObject({
            title: 'Seán · Week 1',
            subtitle: 'PL Matchday 12',
            team: 'Arsenal',
            game: 'Arsenal v Chelsea 2–0',
            result: 'Through ✓',
            tone: 'through',
            notes: [],
        })
        expect(detailsText(details)).toBe('Seán · Week 1 · Arsenal · Arsenal v Chelsea 2–0 · Through ✓')
    })

    it('never says “through” when everyone went out and all stayed in', () => {
        const details = detailsOf(row([]), weekAt(0), pick({ outcome: 'out', reinstated: true }))

        expect(details.tone).toBe('staysIn')
        expect(details.result).not.toContain('Through')
    })

    it('notes an auto pick, an organiser decision and a buy-back', () => {
        const details = detailsOf(row([]), weekAt(1), pick({ auto: true, override: true, boughtBack: true }))

        expect(details.notes).toEqual(['No pick, so we picked for them', 'Organiser decision', 'First pick after buying back in'])
    })

    it('keeps picks hidden until the cut-off', () => {
        const details = detailsOf(row([]), weekAt(2), { kind: 'hidden' })

        expect(details).toMatchObject({ team: null, result: 'Picks show after the cut-off', tone: 'hidden' })
    })
})

describe('runOf', () => {
    it('lists each week the player was in, and leaves out the weeks after they went out', () => {
        const out = row([pick(), pick({ outcome: 'out', teamName: 'Spurs', matchLabel: 'Spurs v Fulham 1–1' }), { kind: 'empty' }])

        const run = runOf(out, weeks)

        expect(run.map((week) => {
            return `${week.weekNumber}:${week.details.result}`
        })).toEqual(['1:Through ✓', '2:Out ✗'])
    })
})
