// Created by Claude driven by Eddie Long on 2026-12-18.
//
// A club’s league position and its last few results, as small circles: green for
// a win, grey for a draw, red for a loss. Each circle also has its letter, so it
// never relies on colour alone. A screen reader hears it in words.

import type { FormResult } from '@/feeds/form'
import { formatOrdinal } from '@/lib/format'

const CIRCLE: Readonly<Record<FormResult, string>> = {
    W: 'bg-form-win',
    D: 'bg-form-draw',
    L: 'bg-form-loss',
}

const SPOKEN: Readonly<Record<FormResult, string>> = {
    W: 'won',
    D: 'drew',
    L: 'lost',
}

interface TeamFormProps {
    readonly position: number | null
    /** Oldest first. */
    readonly form: readonly FormResult[]
}

export function TeamForm({ position, form }: TeamFormProps) {
    if (position === null && form.length === 0) {
        return null
    }

    const results = form.map((result) => {
        return SPOKEN[result]
    }).join(', ')
    const spoken = [
        position === null ? null : `${formatOrdinal(position)} in the league`,
        form.length === 0 ? null : `last ${form.length} games, oldest first: ${results}`,
    ].filter((part) => {
        return part !== null
    }).join(', ')

    return (
        <span className="mt-1 flex items-center justify-center gap-1 text-xs font-normal">
            <span className="sr-only">{spoken}</span>
            {position === null
                ? null
                : <span aria-hidden="true" className="mr-0.5 font-semibold">{formatOrdinal(position)}</span>}
            {form.map((result, index) => {
                return (
                    <span
                        // The same result can repeat, so its place in the run is its identity.
                        key={index}
                        aria-hidden="true"
                        className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] leading-none font-bold text-white ${CIRCLE[result]}`}
                    >
                        {result}
                    </span>
                )
            })}
        </span>
    )
}
