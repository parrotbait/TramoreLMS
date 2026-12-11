// Created by Claude driven by Eddie Long on 2026-12-11.
//
// The footer on every page: Rules, Privacy and Contact. The root layout shows it,
// so a new page gets it without doing anything. Contact opens the player's email
// app, addressed to the club secretary, with the subject filled in.

import Link from 'next/link'

import { brand } from '@/theme/tokens'

/** The mailto address for Contact, with the subject filled in. */
export function contactHref(): string {
    return `mailto:${brand.contactEmail}?subject=${encodeURIComponent(brand.contactSubject)}`
}

export function SiteFooter() {
    return (
        <footer className="px-4 pb-10 pt-2 text-center text-sm">
            <nav aria-label="About the game">
                <Link href="/rules" className="font-semibold text-maroon underline">Rules</Link>
                {' · '}
                <Link href="/privacy" className="font-semibold text-maroon underline">Privacy</Link>
                {' · '}
                <a href={contactHref()} className="font-semibold text-maroon underline">Contact</a>
            </nav>
        </footer>
    )
}
