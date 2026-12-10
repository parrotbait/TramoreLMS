// Created by Claude driven by Eddie Long on 2026-12-10.
//
// The words for one crest on the standings grid, and for a player's whole run.
// The pop-up on a crest and the run under a player's name both use these, so they
// always say the same thing. Pure, with only type imports, so the grid in the
// browser does not pull the rules engine with it.

import type { Verdict } from '@/engine'

import type { ProgressionCell, ProgressionRow, ProgressionWeek } from './progression'

export type DetailTone =
    | 'through'
    | 'out'
    | 'staysIn'
    | 'waiting'
    | 'hidden'
    | 'none'

export interface CellDetails {
    /** For example “Seán · Week 3”. */
    readonly title: string
    /** For example “PL Matchday 14”. */
    readonly subtitle: string
    /** The team, or what stands in for one. */
    readonly team: string | null
    /** For example “Arsenal v Chelsea 2–0”. */
    readonly game: string | null
    /** For example “Through ✓”. */
    readonly result: string
    readonly tone: DetailTone
    /** Anything else worth knowing: an auto pick, an organiser decision, a buy-back. */
    readonly notes: readonly string[]
}

export function detailsOf(row: ProgressionRow, week: ProgressionWeek, cell: ProgressionCell): CellDetails {
    const base = { title: `${row.name} · Week ${week.number}`, subtitle: `PL Matchday ${week.plMatchday}` }

    switch (cell.kind) {
        case 'empty':
            return { ...base, team: null, game: null, result: 'Out by then', tone: 'none', notes: [] }
        case 'hidden':
            return { ...base, team: null, game: null, result: 'Picks show after the cut-off', tone: 'hidden', notes: [] }
        case 'noPick':
            return {
                ...base,
                team: 'No pick',
                game: null,
                result: resultOf(cell.outcome, false),
                tone: toneOf(cell.outcome, false),
                notes: ['Organiser decision'],
            }
        case 'pick':
            break
    }

    const notes = [
        cell.auto ? 'No pick, so we picked for them' : null,
        cell.override ? 'Organiser decision' : null,
        cell.boughtBack ? 'First pick after buying back in' : null,
    ].filter((note): note is string => {
        return note !== null
    })

    return {
        ...base,
        team: cell.teamName,
        game: cell.matchLabel,
        result: resultOf(cell.outcome, cell.reinstated),
        tone: toneOf(cell.outcome, cell.reinstated),
        notes,
    }
}

/** One line, for screen readers and the hover title. */
export function detailsText(details: CellDetails): string {
    return [details.title, details.team, details.game, details.result, ...details.notes]
        .filter((part): part is string => {
            return part !== null
        })
        .join(' · ')
}

export interface RunWeek {
    readonly weekNumber: number
    readonly cell: ProgressionCell
    readonly details: CellDetails
}

/** A player's season, week by week, leaving out the weeks after they went out. */
export function runOf(row: ProgressionRow, weeks: readonly ProgressionWeek[]): readonly RunWeek[] {
    return weeks.flatMap((week, index) => {
        const cell = row.cells[index]
        if (cell === undefined || cell.kind === 'empty') {
            return []
        }

        return [{ weekNumber: week.number, cell, details: detailsOf(row, week, cell) }]
    })
}

function resultOf(outcome: Verdict | 'pending', reinstated: boolean): string {
    if (reinstated) {
        return 'Everyone went out, so all stayed in ↺'
    }

    switch (outcome) {
        case 'through':
            return 'Through ✓'
        case 'out':
            return 'Out ✗'
        case 'pending':
            return 'Waiting for the result'
    }
}

function toneOf(outcome: Verdict | 'pending', reinstated: boolean): DetailTone {
    if (reinstated) {
        return 'staysIn'
    }

    switch (outcome) {
        case 'through':
            return 'through'
        case 'out':
            return 'out'
        case 'pending':
            return 'waiting'
    }
}
