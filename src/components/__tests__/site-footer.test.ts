// Created by Claude driven by Eddie Long on 2026-12-11.

import { describe, expect, it } from 'vitest'

import { contactHref } from '../SiteFooter'

describe('contactHref', () => {
    it('emails the club secretary, with the subject filled in and safe for a link', () => {
        expect(contactHref()).toBe('mailto:tramoreathleticsecretary@gmail.com?subject=Tramore%20Last%20Man%20Standing%202026%2F27')
    })

    it('reads back as the exact subject', () => {
        const subject = new URL(contactHref()).searchParams.get('subject')

        expect(subject).toBe('Tramore Last Man Standing 2026/27')
    })
})
