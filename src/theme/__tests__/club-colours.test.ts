// Created by Claude driven by Eddie Long on 2026-12-06.

import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import {
    MINIMUM_CONTRAST,
    clubColourOf,
    clubSlugs,
    contrastBetween,
    readableOn,
    selectedStyleFor,
} from '../club-colours'
import { colours } from '../tokens'

describe('readableOn', () => {
    it('picks white on dark colours and near-black on light ones', () => {
        expect(readableOn('#132257')).toBe('#FFFFFF')
        expect(readableOn('#FFFFFF')).toBe('#1A1A1A')
        expect(readableOn('#6CABDD')).toBe('#1A1A1A')
        expect(readableOn('#59CBE8')).toBe('#1A1A1A')
        expect(readableOn('#F5A12D')).toBe('#1A1A1A')
    })
})

describe('contrastBetween', () => {
    it('is 21 for black on white, and 1 for the same colour', () => {
        expect(contrastBetween('#000000', '#FFFFFF')).toBeCloseTo(21, 0)
        expect(contrastBetween('#830000', '#830000')).toBeCloseTo(1, 5)
    })
})

describe('every club colour', () => {
    it.each(clubSlugs)('%s has readable text on it', (clubSlug) => {
        const style = selectedStyleFor(clubSlug.replace(/-/g, ' '))

        expect(contrastBetween(style.background, style.text)).toBeGreaterThanOrEqual(MINIMUM_CONTRAST)
    })

    it('covers every club that has a crest, so none is forgotten', () => {
        const crests = JSON.parse(readFileSync('sim/fixtures/pl-2026.json', 'utf8')) as {
            matches: { home: string; away: string }[]
        }
        const names = new Set(crests.matches.flatMap((match) => {
            return [match.home, match.away]
        }))

        for (const name of names) {
            expect(clubColourOf(name), `${name} has no colour`).not.toBeNull()
        }
    })
})

describe('selectedStyleFor', () => {
    it('uses the club’s colour', () => {
        expect(selectedStyleFor('Chelsea').background).toBe('#034694')
        expect(selectedStyleFor('Manchester City').background).toBe('#6CABDD')
    })

    it('makes Spurs white, with dark text, as that is their main colour', () => {
        expect(selectedStyleFor('Tottenham Hotspur')).toMatchObject({ background: '#FFFFFF', text: '#1A1A1A' })
    })

    it('copes with names the way the feed spells them', () => {
        expect(selectedStyleFor('Brighton & Hove Albion').background).toBe('#0057B8')
    })

    it('falls back to the site’s maroon for a club it does not know', () => {
        const style = selectedStyleFor('Some New Club')

        expect(style.background).toBe(colours.maroon)
        expect(style.text).toBe('#FFFFFF')
    })
})
