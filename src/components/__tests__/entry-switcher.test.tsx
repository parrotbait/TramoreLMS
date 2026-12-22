// Created by Claude driven by Eddie Long on 2026-12-22.

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { MyEntry } from '@/entries/gate'

import { EntrySwitcher } from '../EntrySwitcher'

function entry(id: string, name: string): MyEntry {
    return {
        entryId: id,
        competitionId: 'c1',
        competitionName: 'Last Man Standing 2026/27',
        displayName: name,
        status: 'active',
        holdExpiresAt: null,
        entryFeeCents: 1000,
    }
}

const entries = [entry('a', 'Aoife K'), entry('b', 'Seán Ó Briain'), entry('c', 'Aoife K (2)')]

// Working (“Switching…”) needs a form in flight, which a server render can't make. The demo page at
// /preview/switcher shows it. These check the resting state, and that the room for it is already there.
describe('EntrySwitcher at rest', () => {
    const html = renderToStaticMarkup(<EntrySwitcher entries={entries} selectedId="b" action={async () => undefined} />)

    it('shows nothing for a person with one player', () => {
        const one = renderToStaticMarkup(<EntrySwitcher entries={[entries[0] as MyEntry]} selectedId="a" action={async () => undefined} />)

        expect(one).toBe('')
    })

    it('lists every player, with the chosen one selected', () => {
        expect(html).toContain('Playing as')
        expect(html).toContain('>Aoife K</option>')
        expect(html).toContain('>Seán Ó Briain</option>')
        expect(html).toMatch(/<option value="b" selected="">Seán Ó Briain<\/option>/)
    })

    it('is not busy, and the select can be used', () => {
        // The button for browsers without JavaScript holds a hidden “Switching…” of its own. Leave it out.
        const shown = html.replace(/<noscript>.*<\/noscript>/s, '')

        expect(shown).not.toContain('Switching…')
        expect(shown).not.toContain('data-switching')
        expect(shown).not.toContain('disabled=""')
    })

    it('already holds the room the “Switching…” message will use, so nothing moves when it appears', () => {
        expect(html).toMatch(/<span role="status"[^>]*class="[^"]*w-\[5\.5rem\][^"]*"[^>]*><\/span>/)
    })
})
