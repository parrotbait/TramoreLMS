// Created by Claude driven by Eddie Long on 2026-12-23.

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { LiveStrip, TeamOption } from '@/view-models/pick-screen'

import { LiveLabel, LiveStripView, NextGames } from '../PickScreen'

function team(name: string, next: TeamOption['next']): TeamOption {
    return { id: name, name, crestUrl: null, state: 'available', usedInWeek: null, position: null, form: [], next }
}

describe('LiveLabel', () => {
    it('pulses while the game is on, and stands still when the device asks for less motion', () => {
        const html = renderToStaticMarkup(<LiveLabel label="LIVE" />)

        expect(html).toContain('LIVE')
        expect(html).toContain('animate-pulse')
        expect(html).toContain('motion-reduce:animate-none')
    })

    it('does not pulse at half time', () => {
        const html = renderToStaticMarkup(<LiveLabel label="Half time" />)

        expect(html).toContain('Half time')
        expect(html).not.toContain('animate-pulse')
    })

    it('hides the dot from screen readers, which hear the word', () => {
        expect(renderToStaticMarkup(<LiveLabel label="LIVE" />)).toMatch(/<span aria-hidden="true"[^>]*><\/span>LIVE/)
    })
})

describe('LiveStripView', () => {
    const base: LiveStrip = {
        mood: 'winning',
        label: 'LIVE',
        teamName: 'Spurs',
        crestUrl: null,
        scoreLine: 'Spurs 1–0 Bournemouth',
        text: 'You’re winning.',
    }

    it('shows the score and what it means, in gold when winning', () => {
        const html = renderToStaticMarkup(<LiveStripView strip={base} />)

        expect(html).toContain('Spurs 1–0 Bournemouth')
        expect(html).toContain('You’re winning.')
        expect(html).toContain('border-gold')
        expect(html).toContain('role="status"')
    })

    it('is maroon when level or losing, because a draw is out', () => {
        expect(renderToStaticMarkup(<LiveStripView strip={{ ...base, mood: 'level', text: 'Level. You need a goal.' }} />))
            .toContain('border-maroon')
        expect(renderToStaticMarkup(<LiveStripView strip={{ ...base, mood: 'losing', text: 'Losing. You need 2 goals.' }} />))
            .toContain('border-maroon')
    })

    it('is plain, with no score, when the feed has not given one', () => {
        const html = renderToStaticMarkup(<LiveStripView strip={{ ...base, mood: null, scoreLine: null, text: 'Your game is on.' }} />)

        expect(html).toContain('Your game is on.')
        expect(html).toContain('border-line')
        expect(html).not.toContain('<strong>')
    })
})

describe('NextGames', () => {
    const arsenal = team('Arsenal', [
        { week: 3, opponent: 'Liverpool', isHome: true },
        { week: 4, opponent: 'Bournemouth', isHome: false },
    ])
    const chelsea = team('Chelsea', [
        { week: 3, opponent: 'Hull', isHome: false },
        { week: 4, opponent: 'Everton', isHome: true },
    ])
    const html = renderToStaticMarkup(<NextGames home={arsenal} away={chelsea} />)

    it('is a closed “Next games” link, which opens in place', () => {
        expect(html).toContain('<details')
        expect(html).not.toContain('<details open')
        expect(html).toMatch(/<summary[^>]*>Next games/)
    })

    it('lists each opponent plainly, with H or A, and no crests', () => {
        expect(html).toContain('Liverpool <span class="text-muted">(H)</span>')
        expect(html).toContain('Bournemouth <span class="text-muted">(A)</span>')
        expect(html).toContain('Hull <span class="text-muted">(A)</span>')
        expect(html).not.toContain('<img')
    })

    it('says each week once, in the middle, not on both sides', () => {
        expect(html.match(/Wk 3/g)).toHaveLength(1)
        expect(html.match(/Wk 4/g)).toHaveLength(1)
    })

    it('lines up with the team buttons above: two equal columns around a narrow middle', () => {
        expect(html).toContain('grid-cols-[1fr_3.5rem_1fr]')
    })

    it('says “No game” for a team with a week off, and shows nothing at all when there is nothing to show', () => {
        const spurs = team('Spurs', [{ week: 4, opponent: 'Leeds', isHome: true }])

        expect(renderToStaticMarkup(<NextGames home={arsenal} away={spurs} />)).toContain('No game')
        expect(renderToStaticMarkup(<NextGames home={team('A', [])} away={team('B', [])} />)).toBe('')
    })
})
