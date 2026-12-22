// Created by Claude driven by Eddie Long on 2026-12-22.

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { SettledResult } from '@/view-models/pick-screen-extras'

import { RevealCard } from '../ResultReveal'

function result(overrides: Partial<SettledResult>): SettledResult {
    return {
        key: 'ann:3',
        week: 3,
        kind: 'out',
        headline: 'You’re out',
        detail: 'You picked Chelsea. They lost 0–2 to Arsenal.',
        weeksSurvived: 2,
        ...overrides,
    }
}

function render(settled: SettledResult) {
    return renderToStaticMarkup(<RevealCard result={settled} standingsHref="/standings" onClose={() => undefined} />)
}

describe('the “You’re out” card', () => {
    const html = render(result({}))

    it('says what happened, and how long they lasted', () => {
        expect(html).toContain('You’re out')
        expect(html).toContain('You picked Chelsea. They lost 0–2 to Arsenal.')
        expect(html).toContain('You got through 2 weeks.')
    })

    it('is kind, with one short dry line', () => {
        expect(html).toContain('Hard luck. Blame the referee.')
    })

    it('says “1 week”, not “1 weeks”', () => {
        expect(render(result({ weeksSurvived: 1 }))).toContain('You got through 1 week.')
    })

    it('leaves out the count for a player who went out in their first week', () => {
        expect(render(result({ weeksSurvived: 0 }))).not.toContain('You got through')
    })

    it('links to the standings, and can be closed', () => {
        expect(html).toMatch(/<a [^>]*href="\/standings"[^>]*>See the standings<\/a>/)
        expect(html).toMatch(/<button [^>]*type="button"[^>]*>Close<\/button>/)
    })
})

describe('the other result cards', () => {
    it('keep their short “Tap to close” and have no standings link', () => {
        const through = render(result({ kind: 'through', headline: 'You’re through!', detail: 'Week 3 done.' }))

        expect(through).toContain('You’re through!')
        expect(through).toContain('Tap to close')
        expect(through).not.toContain('See the standings')
        expect(through).not.toContain('Blame the referee')
    })

    it('say everyone stays in, without the “out” words', () => {
        const staysIn = render(result({ kind: 'staysIn', headline: 'Everyone went out', detail: 'Pick again.' }))

        expect(staysIn).toContain('Everyone went out')
        expect(staysIn).not.toContain('Blame the referee')
    })
})
