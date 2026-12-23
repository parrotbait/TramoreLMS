// Created by Claude driven by Eddie Long on 2026-12-23.

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import type { GameState } from '@/engine'
import { afterWeek, beforeCutoff, buildState } from '@/engine/testing/builder'
import type { ViewContext } from '@/view-models/context'
import { buildProgression } from '@/view-models/progression'

import { ProgressionGrid } from '../ProgressionGrid'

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
        crestOf: () => {
            return null
        },
    }
}

const state = buildState({
    weeks: [
        { fixtures: [['Arsenal', 'Chelsea', '1-0'], ['Manchester City', 'Fulham', '0-1']] },
        { fixtures: [['Arsenal', 'Fulham'], ['Chelsea', 'Manchester City']] },
    ],
    entries: ['ann', 'bob', 'cat', 'dan'],
    picks: { ann: ['Arsenal'], bob: ['Manchester City'], cat: ['Arsenal'], dan: ['Arsenal'] },
})

function html(now: Date, highlight?: string) {
    const model = buildProgression(contextOf(state, now))
    return renderToStaticMarkup(
        <ProgressionGrid model={model} {...(highlight === undefined ? {} : { highlightEntryId: highlight })} />,
    )
}

describe('the “same team” filter on the standings', () => {
    it('is a third filter, named for your own team with how many are on it', () => {
        expect(html(afterWeek(1), 'ann')).toContain('On Arsenal (3)')
    })

    it('uses the short name, so it fits', () => {
        expect(html(afterWeek(1), 'bob')).toContain('On Man City (1)')
    })

    it('says “By team” for someone with no team this week, so they can still choose one', () => {
        expect(html(afterWeek(1))).toContain('By team')
    })

    it('is not there before the first cut-off, as nobody’s pick can be seen', () => {
        const early = html(beforeCutoff(1), 'ann')

        expect(early).not.toContain('On Arsenal')
        expect(early).not.toContain('By team')
    })

    it('keeps the two filters it had', () => {
        const page = html(afterWeek(1), 'ann')

        expect(page).toContain('Everyone (4)')
        expect(page).toContain('Still in (')
    })
})
