// Created by Claude driven by Eddie Long on 2026-10-31.
//
// The standings page: headline, winner, then the week-by-week grid.

import type { EntryId } from '@/engine'
import type { ProgressionModel } from '@/view-models/progression'
import type { StandingsModel } from '@/view-models/standings'

import { ProgressionGrid } from './ProgressionGrid'

interface StandingsViewProps {
    readonly model: StandingsModel
    readonly progression: ProgressionModel
    readonly highlightEntryId?: EntryId
    /** For example “/picks?week=”, so each week heading opens that week's picks. */
    readonly weekLinkPrefix?: string
}

export function StandingsView({ model, progression, highlightEntryId, weekLinkPrefix }: StandingsViewProps) {
    return (
        <div className="space-y-4">
            <header>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">{model.weekLabel}</p>
                <h2 className="text-2xl font-bold">{model.headline}</h2>
                {model.winnerLine !== null
                    ? <p className="mt-2 rounded-2xl bg-gold px-4 py-3 font-bold text-on-gold">{model.winnerLine}</p>
                    : null}
                {model.waitingLine === null
                    ? null
                    : <p className="mt-1 text-sm text-muted">{model.waitingLine}</p>}
                {model.mayBeOutLine === null
                    ? null
                    : <p className="mt-1 text-sm text-muted">{model.mayBeOutLine}</p>}
            </header>

            <ProgressionGrid
                model={progression}
                {...(highlightEntryId === undefined ? {} : { highlightEntryId })}
                {...(weekLinkPrefix === undefined ? {} : { weekLinkPrefix })}
            />
        </div>
    )
}
