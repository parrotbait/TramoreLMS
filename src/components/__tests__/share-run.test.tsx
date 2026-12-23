// Created by Claude driven by Eddie Long on 2026-12-23.

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ShareRun, ShareRunSheet } from '../ShareRun'

describe('ShareRun at rest', () => {
    const html = renderToStaticMarkup(<ShareRun />)

    it('is a button that says what it does, and nothing is open', () => {
        expect(html).toMatch(/<button [^>]*type="button"[^>]*>Share my run<\/button>/)
        expect(html).not.toContain('role="dialog"')
    })
})

describe('ShareRunSheet', () => {
    const html = renderToStaticMarkup(<ShareRunSheet onClose={() => undefined} />)

    it('is a dialog with the player’s own card in it', () => {
        expect(html).toContain('role="dialog"')
        expect(html).toContain('aria-modal="true"')
        expect(html).toContain('aria-label="Share my run"')
        expect(html).toContain('src="/pick/run.png"')
    })

    it('says it is making the card while the image loads, so the tap has clearly worked', () => {
        expect(html).toContain('Making your card…')
        expect(html).toContain('animate-pulse')
        expect(html).toContain('motion-reduce:animate-none')
    })

    it('has a way to close it', () => {
        expect(html).toMatch(/<button [^>]*type="button"[^>]*>Close<\/button>/)
    })

    it('only offers Share and Download once there is a card to share', () => {
        expect(html).not.toContain('Download')
        expect(html).not.toContain('>Share<')
    })
})
