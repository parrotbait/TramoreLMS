// Created by Claude driven by Eddie Long on 2026-10-31.
//
// Clickable preview of the player screens, driven by the simulator.
// Development only, unless ENABLE_PREVIEW=true.

import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'

import { ResultReveal } from '@/components/ResultReveal'
import { SiteHeader } from '@/components/SiteHeader'
import { isPreviewEnabled } from '@/preview/enabled'
import { YOU, getPreview, viewContextOf } from '@/preview/store'
import { settledResultOf } from '@/view-models/pick-screen-extras'

import { PreviewBar } from './PreviewBar'

export const dynamic = 'force-dynamic'

const LINKS = [
    { href: '/preview', label: 'Home' },
    { href: '/preview/pick', label: 'Pick' },
    { href: '/preview/picks', label: 'Picks' },
    { href: '/preview/standings', label: 'Standings' },
] as const

export default async function PreviewLayout({ children }: { readonly children: ReactNode }) {
    if (!isPreviewEnabled()) {
        notFound()
    }

    // The same “You’re through” and “You’re out” screens the players get, once the results are in.
    // A new simulated season starts again at Week 1, so each season gets its own key to show again.
    const session = await getPreview()
    const settled = settledResultOf(viewContextOf(session), YOU)
    const result = settled === null ? null : { ...settled, key: `${session.seed}:${settled.key}` }

    return (
        <>
            <SiteHeader homeHref="/preview" links={LINKS} />
            <PreviewBar />
            <ResultReveal result={result} standingsHref="/preview/standings" />
            <main className="mx-auto max-w-5xl px-4 py-4 pb-28">{children}</main>
        </>
    )
}
