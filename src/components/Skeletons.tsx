// Created by Claude driven by Eddie Long on 2026-12-22.
//
// Grey shapes shown at once while a player page loads, in the shape of the page that is coming.
// The header and tabs stay put. They pulse gently, and stand still when the device asks for less motion.
// Screen readers hear one “Loading…” and none of the shapes.

/** One grey shape. */
function Block({ className, ...rest }: { readonly className: string } & Readonly<Record<`data-${string}`, boolean>>) {
    return (
        <div
            aria-hidden="true"
            className={`animate-pulse rounded-xl bg-line motion-reduce:animate-none ${className}`}
            {...rest}
        />
    )
}

/** The pick screen: the week banner, then games, each with a box for each team. */
export function PickSkeleton() {
    return (
        <div role="status" aria-busy="true" className="mx-auto max-w-md space-y-3">
            <span className="sr-only">Loading…</span>
            <Block className="h-24 rounded-2xl" data-banner />
            <div className="overflow-hidden rounded-2xl border border-line">
                <Block className="h-10 rounded-none" />
                {[0, 1, 2].map((game) => {
                    return (
                        <div key={game} className="space-y-2 border-t border-line p-2">
                            <Block className="h-4 w-12" />
                            <div className="flex gap-1">
                                <Block className="h-24 flex-1" data-team />
                                <Block className="h-24 flex-1" data-team />
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

/** The Picks and Standings pages: a heading, a row of filters, then a list. */
export function ListSkeleton() {
    return (
        <div role="status" aria-busy="true" className="mx-auto w-full max-w-3xl space-y-3">
            <span className="sr-only">Loading…</span>
            <div className="space-y-2">
                <Block className="h-3 w-24" />
                <Block className="h-8 w-64 max-w-full" />
            </div>
            <div className="flex gap-2">
                <Block className="h-9 w-28" />
                <Block className="h-9 w-28" />
                <Block className="h-9 flex-1" />
            </div>
            {[0, 1, 2, 3, 4, 5, 6].map((row) => {
                return <Block key={row} className="h-14" />
            })}
        </div>
    )
}
