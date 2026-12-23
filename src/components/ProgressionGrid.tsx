// Created by Claude driven by Eddie Long on 2026-10-31.
//
// Week-by-week standings grid. One row per player, one crest per week.
// The cell where a player went out is tinted.
//
//   - Tap a crest: a small card opens beside it, with the team, the game and the result.
//   - Tap a name: that player's whole run opens under their row.
//   - Tap a week heading: everyone's picks for that week, on the Picks page.
//
// The weeks sit straight after the names and grow to the right. A season too
// wide for the screen scrolls sideways, with the names pinned, and opens on the
// latest week.

'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import type { EntryId } from '@/engine'
import { shortTeamName } from '@/lib/short-team-name'
import type {
    ProgressionCell,
    ProgressionModel,
    ProgressionRow,
    ProgressionWeek,
} from '@/view-models/progression'
import { detailsOf, detailsText, runOf } from '@/view-models/progression-details'
import type { CellDetails, DetailTone } from '@/view-models/progression-details'
import { isEntryStillIn, withEntryFirst } from '@/view-models/progression-order'
import { cellSizeFor, currentProgressionWeek } from '@/view-models/progression-week'
import type { CellSize } from '@/view-models/progression-week'

import { TeamCrest } from './TeamCrest'

/**
 * The name column has plenty of room. The weeks sit straight after it, each a fixed width,
 * so a short season starts at the left and grows to the right. Any space left over is at the end.
 */
const NAME_COLUMN_PX = 224
/** The card beside a crest. Never wider than the screen, with a margin. */
const CARD_WIDTH_PX = 288
const CARD_MARGIN_PX = 8
/** Room the card needs below a crest. If there isn't this much, it opens above. */
const CARD_HEIGHT_PX = 170

type Filter =
    | 'everyone'
    | 'stillIn'
    | 'team'

/** The crest whose card is open, and where it is on the screen. */
interface OpenCard {
    readonly entryId: string
    readonly weekNumber: number
    readonly details: CellDetails
    readonly anchor: { readonly top: number; readonly bottom: number; readonly left: number; readonly width: number }
}

interface ProgressionGridProps {
    readonly model: ProgressionModel
    /** The signed-in player's entry, highlighted so they can find themselves. */
    readonly highlightEntryId?: EntryId
    /** For example “/picks?week=”. Each week heading links to that, with the week number. */
    readonly weekLinkPrefix?: string
}

export function ProgressionGrid({ model, highlightEntryId, weekLinkPrefix }: ProgressionGridProps) {
    const scroller = useRef<HTMLDivElement>(null)
    // A player who is still in starts on “Still in”, with their own row first. Everyone else sees everyone.
    const [filter, setFilter] = useState<Filter>(isEntryStillIn(model.sections, highlightEntryId) ? 'stillIn' : 'everyone')
    const [query, setQuery] = useState('')
    const [card, setCard] = useState<OpenCard | null>(null)
    const [openRunId, setOpenRunId] = useState<string | null>(null)
    // “Who else is on my team?”: your own team by default, or any team you pick.
    const ownTeam = useMemo(() => {
        return model.sections.flatMap((section) => {
            return section.rows
        }).find((row) => {
            return row.entryId === highlightEntryId
        })?.weekTeamName ?? null
    }, [model.sections, highlightEntryId])
    const [pickedTeam, setPickedTeam] = useState<string | null>(null)
    const chosenTeam = pickedTeam ?? ownTeam ?? model.sameTeam?.teams[0]?.teamName ?? null
    const [visibleWidth, setVisibleWidth] = useState(0)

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

    // A player's run is as wide as the part of the grid you can see, not the whole season.
    useEffect(() => {
        const element = scroller.current
        if (element === null) {
            return
        }

        const measure = () => {
            setVisibleWidth(element.clientWidth)
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(element)
        return () => {
            observer.disconnect()
        }
    }, [])

    const closeCard = useCallback(() => {
        setCard(null)
    }, [])

    // The card is placed on the screen, so it closes when the page or the grid moves.
    useEffect(() => {
        if (card === null) {
            return
        }

        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                closeCard()
            }
        }
        const grid = scroller.current
        window.addEventListener('keydown', onKey)
        window.addEventListener('scroll', closeCard, { passive: true })
        window.addEventListener('resize', closeCard)
        grid?.addEventListener('scroll', closeCard, { passive: true })
        return () => {
            window.removeEventListener('keydown', onKey)
            window.removeEventListener('scroll', closeCard)
            window.removeEventListener('resize', closeCard)
            grid?.removeEventListener('scroll', closeCard)
        }
    }, [card, closeCard])

    const sections = useMemo(() => {
        const needle = normalise(query)
        return withEntryFirst(model.sections, highlightEntryId)
            .filter((section) => {
                return filter !== 'stillIn' || section.isStillIn
            })
            .map((section) => {
                return {
                    ...section,
                    rows: section.rows.filter((row) => {
                        const isOnTeam = filter !== 'team' || row.weekTeamName === chosenTeam
                        return isOnTeam && (needle === '' || normalise(row.name).includes(needle))
                    }),
                }
            })
            .filter((section) => {
                return section.rows.length > 0
            })
    }, [model.sections, highlightEntryId, filter, query, chosenTeam])

    const stillInCount = model.sections.find((section) => {
        return section.isStillIn
    })?.rows.length ?? 0

    const toggleCard = (row: ProgressionRow, week: ProgressionWeek, cell: ProgressionCell, target: HTMLElement) => {
        if (card?.entryId === row.entryId && card.weekNumber === week.number) {
            setCard(null)
            return
        }

        const rect = target.getBoundingClientRect()
        setCard({
            entryId: row.entryId,
            weekNumber: week.number,
            details: detailsOf(row, week, cell),
            anchor: { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width },
        })
    }

    const toggleRun = (entryId: string) => {
        setCard(null)
        setOpenRunId((current) => {
            return current === entryId ? null : entryId
        })
    }

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Show" className="inline-flex max-w-full flex-wrap rounded-xl border border-line bg-subtle p-0.5">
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
                    {model.sameTeam === null
                        ? null
                        : (
                            <FilterButton
                                isActive={filter === 'team'}
                                onClick={() => {
                                    setFilter('team')
                                }}
                            >
                                {ownTeam === null
                                    ? 'By team'
                                    : `On ${shortTeamName(ownTeam)} (${countOnTeam(model.sameTeam, ownTeam)})`}
                            </FilterButton>
                        )}
                </div>
                <input
                    type="search"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value)
                    }}
                    placeholder="Find a player"
                    aria-label="Find a player"
                    className="min-h-9 min-w-36 flex-1 rounded-xl border border-line bg-surface px-3 text-sm"
                />
            </div>

            {filter === 'team' && model.sameTeam !== null && chosenTeam !== null
                ? (
                    <TeamPicker
                        sameTeam={model.sameTeam}
                        chosenTeam={chosenTeam}
                        onChoose={setPickedTeam}
                    />
                )
                : <p className="text-xs text-muted">Tap a crest for the game, or a name for their whole run.</p>}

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
                                        className="border-b border-line bg-surface p-0 text-center"
                                    >
                                        <WeekHeading week={week} linkPrefix={weekLinkPrefix} />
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
                                        <PlayerRows
                                            key={row.entryId}
                                            size={size}
                                            row={row}
                                            weeks={model.weeks}
                                            isHighlighted={row.entryId === highlightEntryId}
                                            isRunOpen={openRunId === row.entryId}
                                            runWidth={visibleWidth}
                                            openWeek={card?.entryId === row.entryId ? card.weekNumber : null}
                                            onToggleRun={() => {
                                                toggleRun(row.entryId)
                                            }}
                                            onCrest={(week, cell, target) => {
                                                toggleCard(row, week, cell, target)
                                            }}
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

            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="inline-block h-3 w-3 rounded bg-maroon/10 ring-1 ring-maroon/40" />
                    Went out
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-muted" />
                    No pick, so we picked for them
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="inline-block h-3 w-3 rounded ring-2 ring-gold" />
                    Bought back in
                </span>
                <span>Numbers under each week: players still in</span>
            </p>

            {card === null ? null : <CrestCard card={card} onClose={closeCard} />}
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

/** “W3” and the players still in after it. A link to that week's picks, where there is one. */
function WeekHeading({ week, linkPrefix }: {
    readonly week: ProgressionWeek
    readonly linkPrefix: string | undefined
}) {
    const content = (
        <>
            <span className="block text-xs font-bold">W{week.number}</span>
            <span className="block text-[11px] tabular-nums text-muted">{week.survivorsAfter ?? '·'}</span>
        </>
    )
    if (linkPrefix === undefined) {
        return <span className="block px-0.5 py-2">{content}</span>
    }

    return (
        <Link
            href={`${linkPrefix}${week.number}`}
            aria-label={`Everyone’s picks for Week ${week.number}`}
            className="block min-h-11 px-0.5 py-2 text-maroon underline-offset-2 hover:underline"
        >
            {content}
        </Link>
    )
}

/** A player's row, and their run under it when it is open. */
function PlayerRows({ size, row, weeks, isHighlighted, isRunOpen, runWidth, openWeek, onToggleRun, onCrest }: {
    readonly size: CellSize
    readonly row: ProgressionRow
    readonly weeks: readonly ProgressionWeek[]
    readonly isHighlighted: boolean
    readonly isRunOpen: boolean
    readonly runWidth: number
    readonly openWeek: number | null
    readonly onToggleRun: () => void
    readonly onCrest: (week: ProgressionWeek, cell: ProgressionCell, target: HTMLElement) => void
}) {
    const nameClass = isHighlighted
        ? 'bg-gold font-bold text-on-gold'
        : 'bg-surface font-medium'
    const cellClass = isHighlighted ? 'bg-gold/15 p-0.5' : 'p-0.5'
    const showYouTag = isHighlighted && row.name !== 'You'
    const runId = `run-${row.entryId}`

    return (
        <>
            <tr>
                <th scope="row" className={`sticky left-0 z-10 p-0 text-left ${nameClass}`}>
                    <button
                        type="button"
                        aria-expanded={isRunOpen}
                        aria-controls={runId}
                        onClick={onToggleRun}
                        className="flex min-h-11 w-full items-center gap-1.5 px-3 text-left"
                    >
                        <span aria-hidden="true" className={`text-xs transition-transform ${isRunOpen ? 'rotate-90' : ''}`}>
                            ▸
                        </span>
                        <span className="min-w-0 truncate">
                            {row.isWinner ? '🏆 ' : ''}
                            {row.name}
                        </span>
                        {showYouTag
                            ? <span className="shrink-0 rounded bg-surface px-1 py-px text-[10px] font-bold uppercase text-ink">You</span>
                            : null}
                    </button>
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
                                label={detailsText(detailsOf(row, week, cell))}
                                isOpen={openWeek === week.number}
                                onPress={(target) => {
                                    onCrest(week, cell, target)
                                }}
                            />
                        </td>
                    )
                })}
            </tr>
            {isRunOpen
                ? (
                    <tr id={runId}>
                        <td colSpan={weeks.length + 1} className="border-b border-line bg-subtle p-0">
                            <div className="sticky left-0 px-3 py-2" style={runWidth > 0 ? { width: runWidth } : undefined}>
                                <PlayerRun row={row} weeks={weeks} />
                            </div>
                        </td>
                    </tr>
                )
                : null}
        </>
    )
}

/** Every week of one player's season, in order. */
function PlayerRun({ row, weeks }: { readonly row: ProgressionRow; readonly weeks: readonly ProgressionWeek[] }) {
    const run = runOf(row, weeks)
    if (run.length === 0) {
        return <p className="text-sm text-muted">No picks to show yet.</p>
    }

    return (
        <ol className="space-y-1.5">
            {run.map((week) => {
                const { details, cell } = week
                return (
                    <li key={week.weekNumber} className="flex items-start gap-2 text-sm">
                        <span className="w-8 shrink-0 pt-0.5 text-xs font-bold text-muted">W{week.weekNumber}</span>
                        {cell.kind === 'pick'
                            ? <TeamCrest name={cell.teamName} src={cell.crestUrl} size={22} />
                            : <span aria-hidden="true" className="inline-block h-[22px] w-[22px] shrink-0" />}
                        <span className="min-w-0 flex-1 space-y-0.5">
                            <span className="block font-semibold">{details.game ?? details.team ?? details.result}</span>
                            {details.team === null
                                ? null
                                : <ResultTag tone={details.tone} text={details.result} />}
                            {details.notes.length === 0
                                ? null
                                : <span className="block text-xs text-muted">{details.notes.join(' · ')}</span>}
                        </span>
                    </li>
                )
            })}
        </ol>
    )
}

function Cell({ size, cell, label, isOpen, onPress }: {
    readonly size: CellSize
    readonly cell: ProgressionCell
    readonly label: string
    readonly isOpen: boolean
    readonly onPress: (target: HTMLElement) => void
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
    const open = isOpen ? 'outline-2 outline-offset-1 outline-maroon' : ''

    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            data-crest
            onClick={(event) => {
                onPress(event.currentTarget)
            }}
            style={{ width: size.box, height: size.box }}
            className={`relative mx-auto flex items-center justify-center rounded-lg transition-transform active:scale-95 ${tone} ${open}`}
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

/**
 * The card beside a crest. It sits under the crest, or above it when there isn't room below,
 * and never past the edge of the screen. Tap outside it, press Escape, or scroll to close it.
 */
function CrestCard({ card, onClose }: { readonly card: OpenCard; readonly onClose: () => void }) {
    const ref = useRef<HTMLDivElement>(null)
    const { details, anchor } = card

    // A tap anywhere else closes it. A tap on another crest closes this one and opens that one.
    useEffect(() => {
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target
            const isOnCard = target instanceof Node && ref.current?.contains(target) === true
            const isOnCrest = target instanceof Element && target.closest('[data-crest]') !== null
            if (!isOnCard && !isOnCrest) {
                onClose()
            }
        }
        document.addEventListener('pointerdown', onPointerDown)
        return () => {
            document.removeEventListener('pointerdown', onPointerDown)
        }
    }, [onClose])

    const width = Math.min(CARD_WIDTH_PX, window.innerWidth - 2 * CARD_MARGIN_PX)
    const centre = anchor.left + anchor.width / 2
    const left = Math.min(Math.max(centre - width / 2, CARD_MARGIN_PX), window.innerWidth - width - CARD_MARGIN_PX)
    const isBelow = anchor.bottom + CARD_HEIGHT_PX + CARD_MARGIN_PX <= window.innerHeight
    const position = isBelow
        ? { top: anchor.bottom + CARD_MARGIN_PX }
        : { bottom: window.innerHeight - anchor.top + CARD_MARGIN_PX }

    return (
        <div
            ref={ref}
            role="dialog"
            aria-label={details.title}
            className="fixed z-50 rounded-2xl border border-line bg-surface p-3 text-sm shadow-xl motion-safe:animate-[reveal-pop_0.12s_ease-out]"
            style={{ left, width, ...position }}
        >
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="truncate font-bold">{details.title}</p>
                    <p className="text-xs text-muted">{details.subtitle}</p>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="-mr-1 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl text-muted"
                >
                    ×
                </button>
            </div>
            {details.team === null
                ? <p className="mt-2 text-muted">{details.result}</p>
                : (
                    <div className="mt-2 space-y-1">
                        <p className="font-semibold">{details.game ?? details.team}</p>
                        <ResultTag tone={details.tone} text={details.result} />
                        {details.notes.map((note) => {
                            return <p key={note} className="text-xs text-muted">{note}</p>
                        })}
                    </div>
                )}
        </div>
    )
}

const TONE_CLASS: Readonly<Record<DetailTone, string>> = {
    through: 'bg-gold text-on-gold',
    out: 'bg-maroon text-on-maroon',
    staysIn: 'border border-gold bg-subtle text-ink',
    waiting: 'bg-subtle text-muted',
    hidden: 'bg-subtle text-muted',
    none: 'bg-subtle text-muted',
}

function ResultTag({ tone, text }: { readonly tone: DetailTone; readonly text: string }) {
    return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${TONE_CLASS[tone]}`}>{text}</span>
}

/** Case- and accent-insensitive, so “sean” finds “Seán”. */
function normalise(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
}

function countOnTeam(sameTeam: NonNullable<ProgressionModel['sameTeam']>, teamName: string): number {
    return sameTeam.teams.find((team) => {
        return team.teamName === teamName
    })?.count ?? 0
}

/** Choose which team to look at, and say how many players are on it. */
function TeamPicker({ sameTeam, chosenTeam, onChoose }: {
    readonly sameTeam: NonNullable<ProgressionModel['sameTeam']>
    readonly chosenTeam: string
    readonly onChoose: (teamName: string) => void
}) {
    const count = countOnTeam(sameTeam, chosenTeam)

    return (
        <div className="space-y-1">
            <label className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm">
                <span className="shrink-0 text-muted">Team</span>
                <select
                    value={chosenTeam}
                    onChange={(event) => {
                        onChoose(event.target.value)
                    }}
                    className="min-h-10 min-w-0 flex-1 bg-transparent font-semibold"
                >
                    {sameTeam.teams.map((team) => {
                        return <option key={team.teamName} value={team.teamName}>{team.teamName} ({team.count})</option>
                    })}
                </select>
            </label>
            <p className="text-xs text-muted">
                {count} {count === 1 ? 'player' : 'players'} picked {chosenTeam} in Week {sameTeam.week}.
            </p>
        </div>
    )
}
