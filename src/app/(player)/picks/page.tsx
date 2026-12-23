// Created by Claude driven by Eddie Long on 2026-11-03.

import { PicksReveal } from '@/components/PicksReveal'
import { loadPlayerPage } from '@/player/load'
import { buildPicksReveal, picksTabs } from '@/view-models/picks-reveal'

interface PicksPageProps {
    readonly searchParams: Promise<{ readonly week?: string }>
}

export default async function PicksPage({ searchParams }: PicksPageProps) {
    const page = await loadPlayerPage()
    if (page.kind !== 'ready') {
        return null
    }

    if (page.currentWeek === null) {
        return (
            <section className="plain-headings mx-auto max-w-md rounded-2xl border-2 border-line bg-surface px-4 py-4">
                <h2 className="font-bold">No picks yet</h2>
                <p className="mt-1 text-sm text-muted">Everyone’s picks appear here after each cut-off.</p>
            </section>
        )
    }

    const tabs = picksTabs(page.context, page.currentWeek, Number((await searchParams).week))
    const weekNumber = tabs.selectedWeek
    const weekLinks = tabs.weekNumbers.map((number) => {
        return { weekNumber: number, href: `/picks?week=${number}` }
    })

    return (
        <div className="plain-headings mx-auto max-w-md">
            <PicksReveal model={buildPicksReveal(page.context, weekNumber)} weekLinks={weekLinks} />
        </div>
    )
}
