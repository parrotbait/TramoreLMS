// Created by Claude driven by Eddie Long on 2026-11-25.

import { describe, expect, it } from 'vitest'

import { resolveSiteUrl } from '../site-host'

const canonical = 'https://tramorelastmanstanding.ie'
const vercel = 'tramorelastmanstanding.vercel.app'
const base = { canonical, aliases: 'www.tramorelastmanstanding.ie', vercelProduction: vercel }

describe('resolveSiteUrl', () => {
    it('stays on the address the player started on, when it is one of ours', () => {
        expect(resolveSiteUrl({ ...base, host: 'tramorelastmanstanding.ie' })).toBe(canonical)
        expect(resolveSiteUrl({ ...base, host: 'www.tramorelastmanstanding.ie' })).toBe('https://www.tramorelastmanstanding.ie')
        expect(resolveSiteUrl({ ...base, host: vercel })).toBe(`https://${vercel}`)
    })

    it('ignores case and spaces in the host', () => {
        expect(resolveSiteUrl({ ...base, host: ' TramoreLastManStanding.IE ' })).toBe(canonical)
    })

    it('falls back to the main address for a host that is not ours', () => {
        expect(resolveSiteUrl({ ...base, host: 'evil.example' })).toBe(canonical)
        expect(resolveSiteUrl({ ...base, host: 'tramorelastmanstanding.ie.evil.example' })).toBe(canonical)
    })

    it('falls back when there is no host', () => {
        expect(resolveSiteUrl({ ...base, host: null })).toBe(canonical)
        expect(resolveSiteUrl({ ...base, host: '' })).toBe(canonical)
    })

    it('does not use an alias that is not configured', () => {
        expect(resolveSiteUrl({ ...base, aliases: undefined, host: 'www.tramorelastmanstanding.ie' })).toBe(canonical)
    })

    it('uses http for localhost, so local development works', () => {
        expect(resolveSiteUrl({
            host: 'localhost:3000',
            canonical: 'http://localhost:3000',
            aliases: undefined,
            vercelProduction: undefined,
        })).toBe('http://localhost:3000')
    })
})
