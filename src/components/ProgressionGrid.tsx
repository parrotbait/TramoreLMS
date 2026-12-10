// Created by Claude driven by Eddie Long on 2026-10-31.
//
// Week-by-week standings grid. One row per player, one crest per week.
// The cell where a player went out is tinted. Everything else is in the
// details line: tap or hover a crest.
//
// The grid fills the page width and the page scrolls down as normal. Only a
// season too wide for the screen scrolls sideways. Then the names stay pinned
// and the grid opens on the latest week.

'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import type { EntryId, Verdict } from '@/engine'
import type {
    ProgressionCell,
    ProgressionModel,
    ProgressionRow,
    ProgressionWeek,
} from '@/view-models/progression'
import { isEntryStillIn, withEntryFirst } from '@/view-models/progression-order'
import { cellSizeFor, currentProgressionWeek } from '@/view-models/progression-week'
import type { CellSize } from '@/view-models/progression-week'

import { TeamCrest } from './TeamCrest'

/**
 * The name column has plenty of room. The weeks sit straight after it, each a fixed width,
 * so a short season starts at the left and grows to the right. Any space left over is at the end.
 */
const NAME_COLUMN_PX = 224

type Filter =
    | 'everyone'
    | 'stillIn'

interface Selection {
    readonly row: ProgressionRow
    readonly week: ProgressionWeek
    readonly cell: ProgressionCell
}

interface ProgressionGridProps {
    readonly model: ProgressionModel
    /** The signed-in player's entry, highlighted so they can find themselves. */
    readonly highlightEntryId?: EntryId
}

export function ProgressionGrid({ model, highlightEntryId }: ProgressionGridProps) {
    const scroller = useRef<HTMLDivElement>(null)
    // A player who is still in starts on “Still in”, with their own row first. Everyone else sees everyone.
    const [filter, setFilter] = useState<Filter>(isEntryStillIn(model.sections, highlightEntryId) ? 'stillIn' : 'everyone')
    const [query, setQuery] = useState('')
    const [selection, setSelection] = useState<Selection | null>(null)

    // Open on the week that is being played, not on the last week of the season.
    const currentWeek = currentProgressionWeek(model.weeks)
    const size = cellSizeFor(model.weeks.length)
    useEffect(() => {
        const element = scroller.current
        const column = element?.querySelector<HTMLElement>(`[data-week="${currentWeek}"]`)
        const nameColumn = element?.querySelector<HTMLElement>('[data-name-column]')
        if (element === null || element === undefined || column === null || column === undefined) {
            return
        }

        // Put the live week next to the player names, with the week before it showing for context.
        const offset = column.getBoundingClientRect().left - element.getBoundingClientRect().left + element.scrollLeft
        const stickyWidth = nameColumn?.offsetWidth ?? 0
        element.scrollLeft = Math.max(0, offset - stickyWidth - column.offsetWidth)
    }, [currentWeek])

    const sections = useMemo(() => {
        const needle = normalise(query)
        return withEntryFirst(model.sections, highlightEntryId)
            .filter((section) => {
                return filter === 'everyone' || section.isStillIn
            })
            .map((section) => {
                return {
                    ...section,
                    rows: section.rows.filter((row) => {
                        return needle === '' || normalise(row.name).includes(needle)
                    }),
                }
            })
            .filter((section) => {
                return section.rows.length > 0
            })
    }, [model.sections, highlightEntryId, filter, query])

    const stillInCount = model.sections.find((section) => {
        return section.isStillIn
    })?.rows.length ?? 0

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Show" className="inline-flex rounded-xl border border-line bg-subtle p-0.5">
                    <FilterButton
                        isActive={filter === 'everyone'}
                        onClick={() => {
                            setFilter('everyone')
                        }}
                    >
                        Everyone ({model.totalEntries})
                    </FilterButton>
                    <FilterButton
                        isActive={filter === 'stillIn'}
                        onClick={() => {
                            setFilter('stillIn')
                        }}
                    >
                        Still in ({stillInCount})
                    </FilterButton>
                </div>
                <input
                    type="search"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value)
                    }}
                    placeholder="Find a player"
                    aria-label="Find a player"
                    className="min-h-9 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm"
                />
            </div>

            <div ref={scroller} className="overflow-x-auto rounded-2xl border border-line bg-surface">
                <table
                    className="table-fixed border-separate border-spacing-0 text-sm"
                    style={{ width: NAME_COLUMN_PX + model.weeks.length * size.column }}
                >
                    <colgroup>
                        <col style={{ width: NAME_COLUMN_PX }} />
                        {model.weeks.map((week) => {
                            return <col key={week.number} style={{ width: size.column }} />
                        })}
                    </colgroup>
                    <thead>
                        <tr>
                            <th
                                scope="col"
                                data-name-column
                                className="sticky left-0 z-30 border-b border-line bg-surface px-3 py-2 text-left text-xs font-semibold text-muted"
                            >
                                Player
                            </th>
                            {model.weeks.map((week) => {
                                return (
                                    <th
                                        key={week.number}
                                        scope="col"
                                        data-week={week.number}
                                        title={`Week ${week.number}, PL Matchday ${week.plMatchday}`}
                                        className="border-b border-line bg-surface px-0.5 py-2 text-center"
                                    >
                                        <span className="block text-xs font-bold">W{week.number}</span>
                                        <span className="block text-[11px] tabular-nums text-muted">
                                            {week.survivorsAfter ?? '·'}
                                        </span>
                                    </th>
                                )
                            })}
                        </tr>
                    </thead>
                    {sections.map((section) => {
                        const showTitle = sections.length > 1 || !section.isStillIn
                        return (
                            <tbody key={section.key}>
                                {showTitle
                                    ? (
                                        <tr>
                                            <th colSpan={model.weeks.length + 1} scope="colgroup" className="bg-subtle p-0 text-left">
                                                <span className="sticky left-0 block px-3 py-1 text-xs font-semibold text-muted">
                                                    {section.title}
                                                </span>
                                            </th>
                                        </tr>
                                    )
                                    : null}
                                {section.rows.map((row) => {
                                    return (
                                        <PlayerRow
                                            size={size}
                                            key={row.entryId}
                                            row={row}
                                            weeks={model.weeks}
                                            isHighlighted={row.entryId === highlightEntryId}
                                            selection={selection}
                                            onSelect={setSelection}
                                        />
                                    )
                                })}
                            </tbody>
                        )
                    })}
                </table>
                {sections.length === 0
                    ? <p className="px-3 py-6 text-center text-sm text-muted">No players match “{query}”.</p>
                    : null}
            </div>

            <p aria-live="polite" className="min-h-10 rounded-xl bg-subtle px-3 py-2 text-sm">
                {selection === null
                    ? <span className="text-muted">Tap a crest for the details.</span>
                    : describe(selection.row, selection.week, selection.cell)}
            </p>

            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="inline-block h-3 w-3 rounded bg-maroon/10 ring-1 ring-maroon/40" />
                    Went out
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-muted" />
                    No pick, so we picked for you
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="inline-block h-3 w-3 rounded ring-2 ring-gold" />
                    Bought back in
                </span>
                <span>Numbers under each week: players still in</span>
            </p>
        </div>
    )
}

function FilterButton({ isActive, onClick, children }: {
    readonly isActive: boolean
    readonly onClick: () => void
    readonly children: ReactNode
}) {
    return (
        <button
            type="button"
            aria-pressed={isActive}
            onClick={onClick}
            className={`min-h-8 rounded-lg px-3 text-xs font-semibold ${isActive ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}
        >
            {children}
        </button>
    )
}

function PlayerRow({ size, row, weeks, isHighlighted, selection, onSelect }: {
    readonly size: CellSize
    readonly row: ProgressionRow
    readonly weeks: readonly ProgressionWeek[]
    readonly isHighlighted: boolean
    readonly selection: Selection | null
    readonly onSelect: (selection: Selection) => void
}) {
    const nameClass = isHighlighted
        ? 'bg-gold font-bold text-on-gold'
        : 'bg-surface font-medium'
    const cellClass = isHighlighted ? 'bg-gold/15 p-0.5' : 'p-0.5'
    const showYouTag = isHighlighted && row.name !== 'You'

    return (
        <tr>
            <th scope="row" className={`sticky left-0 z-10 truncate px-3 text-left ${nameClass}`}>
                {row.isWinner ? '🏆 ' : ''}
                {row.name}
                {showYouTag
                    ? <span className="ml-1.5 rounded bg-surface px-1 py-px text-[10px] font-bold uppercase text-ink">You</span>
                    : null}
            </th>
            {row.cells.map((cell, index) => {
                const week = weeks[index]
                if (week === undefined) {
                    return null
                }

                return (
                    <td key={week.number} className={cellClass}>
                        <Cell
                            size={size}
                            cell={cell}
                            label={describe(row, week, cell)}
                            isSelected={isSelectedCell(selection, row, week)}
                            onSelect={() => {
                                onSelect({ row, week, cell })
                            }}
                        />
                    </td>
                )
            })}
        </tr>
    )
}

function Cell({ size, cell, label, isSelected, onSelect }: {
    readonly size: CellSize
    readonly cell: ProgressionCell
    readonly label: string
    readonly isSelected: boolean
    readonly onSelect: () => void
}) {
    switch (cell.kind) {
        case 'empty':
            return <span className="mx-auto block" style={{ width: size.box, height: size.box }} aria-hidden="true" />
        case 'hidden':
            return (
                <span
                    title={label}
                    aria-label={label}
                    className="mx-auto block rounded-lg border border-dashed border-line"
                    style={{ width: size.box, height: size.box }}
                />
            )
        case 'noPick':
        case 'pick':
            break
    }

    const isOut = cell.outcome === 'out' && !(cell.kind === 'pick' && cell.reinstated)
    const isBoughtBack = cell.kind === 'pick' && cell.boughtBack
    const isAuto = cell.kind === 'pick' && cell.auto
    const isPass = cell.kind === 'pick' && cell.teamName === 'Pass'
    const tone = isOut
        ? 'bg-maroon/10 ring-1 ring-maroon/40'
        : isBoughtBack
            ? 'ring-2 ring-gold'
            : cell.outcome === 'pending'
                ? 'border border-dashed border-line'
                : ''
    const selected = isSelected ? 'outline-2 outline-maroon' : ''

    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            onClick={onSelect}
            onMouseEnter={onSelect}
            onFocus={onSelect}
            style={{ width: size.box, height: size.box }}
            className={`relative mx-auto flex items-center justify-center rounded-lg ${tone} ${selected}`}
        >
            {cell.kind === 'pick' && !isPass
                ? <TeamCrest name={cell.teamName} src={cell.crestUrl} size={size.crest} />
                : <span className="text-[10px] font-semibold text-muted">{isPass ? 'Pass' : '—'}</span>}
            {isAuto
                ? <span aria-hidden="true" className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-muted" />
                : null}
        </button>
    )
}

function isSelectedCell(selection: Selection | null, row: ProgressionRow, week: ProgressionWeek): boolean {
    if (selection === null) {
        return false
    }

    return selection.row.entryId === row.entryId && selection.week.number === week.number
}

function describe(row: ProgressionRow, week: ProgressionWeek, cell: ProgressionCell): string {
    const prefix = `${row.name} · Week ${week.number} (PL Matchday ${week.plMatchday})`

    switch (cell.kind) {
        case 'empty':
            return `${prefix} · out by then`
        case 'hidden':
            return `${prefix} · picks show after the cut-off`
        case 'noPick':
            return `${prefix} · no pick · ${outcomeText(cell.outcome)} (organiser decision)`
        case 'pick':
            break
    }

    const team = cell.matchLabel === null ? cell.teamName : `${cell.teamName} (${cell.matchLabel})`
    const parts = [prefix, team, cell.reinstated ? 'Everyone went out, so all stayed in' : outcomeText(cell.outcome)]

    if (cell.auto) {
        parts.push('No pick, so we picked for you')
    }

    if (cell.override) {
        parts.push('Organiser decision')
    }

    if (cell.boughtBack) {
        parts.push('First pick after buying back in')
    }

    return parts.join(' · ')
}

function outcomeText(outcome: Verdict | 'pending'): string {
    switch (outcome) {
        case 'through':
            return 'Through'
        case 'out':
            return 'Out'
        case 'pending':
            return 'Waiting for the result'
    }
}

/** Case- and accent-insensitive, so “sean” finds “Seán”. */
function normalise(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
}
