// Created by Claude driven by Eddie Long on 2026-12-22.
//
// Development only. Shows the loading placeholders for as long as you like, as the real ones
// are gone in a blink on a fast connection. Open /preview/skeleton.

import { ListSkeleton, PickSkeleton } from '@/components/Skeletons'

export default function PreviewSkeletonPage() {
    return (
        <div className="mx-auto max-w-md space-y-8">
            <section className="space-y-2">
                <h2 className="text-lg font-bold">Pick page while it loads</h2>
                <PickSkeleton />
            </section>
            <section className="space-y-2">
                <h2 className="text-lg font-bold">Picks and Standings while they load</h2>
                <ListSkeleton />
            </section>
        </div>
    )
}
