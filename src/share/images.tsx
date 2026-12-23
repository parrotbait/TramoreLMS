// Created by Claude driven by Eddie Long on 2026-11-04.
//
// The WhatsApp images, drawn with next/og (Satori). 1080 pixels wide, as tall
// as the content needs. Satori supports a subset of CSS: every box with more
// than one child is a flex box, and sizes are explicit.
//
// No emoji: they would need an emoji font fetched from a CDN at render time.

import type { ReactElement } from 'react'

import { brand, colours } from '@/theme/tokens'

import type { FixturesImageModel, PicksImageModel, StatusImageModel } from './models'
import type { RunImageModel, RunWeek } from './run'

export const IMAGE_WIDTH = 1080
const PADDING = 56
const HEADER_HEIGHT = 230
const FOOTER_HEIGHT = 96

/** Images as data URIs. Satori never fetches. A missing image leaves a gap. */
export interface ImageAssets {
    readonly logo: string | null
    /** A team crest by its public path, such as `/crests/arsenal.png`. */
    readonly crestOf: (publicPath: string) => string | null
}

interface Sized {
    readonly element: ReactElement
    readonly height: number
}

const CONTENT_WIDTH = IMAGE_WIDTH - PADDING * 2
const OUT_ROW_HEIGHT = 76
/** The row less the crest, the count and the gaps. */
const OUT_TEXT_WIDTH = CONTENT_WIDTH - 52 - 180 - 20 * 2
const NAME_ROW_HEIGHT = 54
const SECTION_TITLE_HEIGHT = 64

/**
 * The standings after a week: the headline, one dot per player, and the teams that put
 * players out. Names only once few are left. Every line of text is one line high, and is
 * cut short with “…” if it is too long, so nothing can run into the next line.
 */
export function statusImage(model: StatusImageModel, assets: ImageAssets): Sized {
    const total = model.dots.stillIn + model.dots.outThisWeek + model.dots.outEarlier
    const wall = dotWallLayout(total)
    const names = model.stillInNames ?? []
    const nameRows = Math.ceil(names.length / 2)

    const sections: Sized[] = [
        { height: 120, element: <Headline text={model.headline} /> },
    ]
    if (model.winnerLine !== null) {
        sections.push({ height: 110, element: <Winner text={model.winnerLine.replace(/^\p{Extended_Pictographic}\s*/u, '')} /> })
    }

    if (total > 0) {
        sections.push({ height: wall.height + 80, element: <DotWall dots={model.dots} layout={wall} /> })
    }

    if (model.outByTeam.length > 0) {
        sections.push({
            height: SECTION_TITLE_HEIGHT + model.outByTeam.length * OUT_ROW_HEIGHT + 24,
            element: <OutByTeam teams={model.outByTeam} assets={assets} />,
        })
    }

    if (names.length > 0) {
        sections.push({
            height: SECTION_TITLE_HEIGHT + nameRows * NAME_ROW_HEIGHT + 24,
            element: <NameColumns title="Still in" names={names} />,
        })
    }

    const height = HEADER_HEIGHT + sections.reduce((sum, section) => {
        return sum + section.height
    }, 0) + FOOTER_HEIGHT + PADDING

    return {
        height,
        element: (
            <Frame>
                <Header title={model.title} subtitle={model.subtitle} logo={assets.logo} />
                <div style={{ display: 'flex', flexDirection: 'column', padding: `24px ${PADDING}px 0` }}>
                    {sections.map((section, index) => {
                        return (
                            <div key={index} style={{ display: 'flex', height: section.height }}>
                                {section.element}
                            </div>
                        )
                    })}
                </div>
                <Footer text={model.footer} />
            </Frame>
        ),
    }
}

interface DotWallLayout {
    readonly columns: number
    readonly cell: number
    readonly dot: number
    readonly height: number
}

/** The biggest dots that fit every player in a wall no taller than about 420 pixels. */
function dotWallLayout(total: number): DotWallLayout {
    for (const cell of [48, 40, 32, 26, 20, 16]) {
        const columns = Math.floor(CONTENT_WIDTH / cell)
        const rows = Math.ceil(total / columns)
        if (rows * cell <= 420 || cell === 16) {
            return { columns, cell, dot: Math.round(cell * 0.72), height: rows * cell }
        }
    }

    return { columns: 60, cell: 16, dot: 12, height: Math.ceil(total / 60) * 16 }
}

function DotWall({ dots, layout }: { readonly dots: StatusImageModel['dots']; readonly layout: DotWallLayout }) {
    const kinds = [
        ...Array.from({ length: dots.stillIn }, () => {
            return 'in' as const
        }),
        ...Array.from({ length: dots.outThisWeek }, () => {
            return 'outNow' as const
        }),
        ...Array.from({ length: dots.outEarlier }, () => {
            return 'outBefore' as const
        }),
    ]
    const key = [
        { kind: 'in' as const, label: `Still in ${dots.stillIn}` },
        { kind: 'outNow' as const, label: `Out this week ${dots.outThisWeek}` },
        ...(dots.outEarlier === 0 ? [] : [{ kind: 'outBefore' as const, label: `Out before ${dots.outEarlier}` }]),
    ]

    return (
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', width: layout.columns * layout.cell, height: layout.height }}>
                {kinds.map((kind, index) => {
                    return (
                        <div key={index} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: layout.cell, height: layout.cell }}>
                            <Dot kind={kind} size={layout.dot} />
                        </div>
                    )
                })}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 36, height: 80 }}>
                {key.map((item) => {
                    return (
                        <div key={item.kind} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 28, color: colours.text }}>
                            <Dot kind={item.kind} size={24} />
                            {item.label}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

function Dot({ kind, size }: { readonly kind: 'in' | 'outNow' | 'outBefore'; readonly size: number }) {
    const fill = kind === 'in' ? colours.maroon : kind === 'outNow' ? colours.gold : colours.line
    return <div style={{ display: 'flex', width: size, height: size, borderRadius: size / 2, background: fill }} />
}

function OutByTeam({ teams, assets }: { readonly teams: StatusImageModel['outByTeam']; readonly assets: ImageAssets }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
            <SectionTitle text="Out this week" />
            {teams.map((team) => {
                const crest = team.crestUrl === null ? null : assets.crestOf(team.crestUrl)
                return (
                    <div
                        key={team.teamName}
                        style={{ display: 'flex', alignItems: 'center', gap: 20, height: OUT_ROW_HEIGHT, borderTop: `2px solid ${colours.line}` }}
                    >
                        {crest === null
                            ? <div style={{ display: 'flex', width: 52, height: 52 }} />
                            : (
                                // Satori only understands a plain img. next/image can't render here.
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={crest} width={52} height={52} style={{ objectFit: 'contain' }} />
                            )}
                        <div style={{ display: 'flex', alignItems: 'center', width: OUT_TEXT_WIDTH, gap: 12 }}>
                            <div style={{ display: 'flex', flexShrink: 0, fontSize: 32, fontWeight: 700, color: colours.text }}>
                                {team.teamName}
                            </div>
                            {team.result === ''
                                ? null
                                : (
                                    <div
                                        style={{
                                            display: 'block',
                                            flexGrow: 1,
                                            overflow: 'hidden',
                                            whiteSpace: 'nowrap',
                                            textOverflow: 'ellipsis',
                                            fontSize: 28,
                                            color: colours.muted,
                                        }}
                                    >
                                        {team.result}
                                    </div>
                                )}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', width: 180, fontSize: 32, fontWeight: 700, color: colours.maroon }}>
                            {`${team.count} out`}
                        </div>
                    </div>
                )
            })}
        </div>
    )
}

function NameColumns({ title, names }: { readonly title: string; readonly names: readonly string[] }) {
    const width = Math.floor(CONTENT_WIDTH / 2)
    return (
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
            <SectionTitle text={title} />
            <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                {names.map((name) => {
                    return (
                        <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 14, width, height: NAME_ROW_HEIGHT }}>
                            <div style={{ display: 'flex', width: 18, height: 18, borderRadius: 9, background: colours.maroon }} />
                            <OneLine width={width - 18 - 14 - 16} fontSize={32}>{name}</OneLine>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

/** Text that stays on one line. Anything too long is cut short with “…”. */
function OneLine({ width, fontSize, children }: {
    readonly width: number
    readonly fontSize: number
    readonly children: string
}) {
    return (
        <div
            style={{
                display: 'block',
                width,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
                fontSize,
                color: colours.text,
            }}
        >
            {children}
        </div>
    )
}

export function picksImage(model: PicksImageModel, assets: ImageAssets): Sized {
    const most = Math.max(1, ...model.teams.map((team) => {
        return team.count
    }))
    const rowHeight = 84
    const height = HEADER_HEIGHT + 120 + Math.max(1, model.teams.length) * rowHeight + FOOTER_HEIGHT + PADDING

    return {
        height,
        element: (
            <Frame>
                <Header title={model.title} subtitle={model.subtitle} logo={assets.logo} />
                <div style={{ display: 'flex', flexDirection: 'column', padding: `24px ${PADDING}px 0` }}>
                    <div style={{ display: 'flex', height: 120 }}>
                        <Headline text={model.isRevealed ? `${model.total} picks` : 'Picks show after the cut-off'} />
                    </div>
                    {model.teams.map((team) => {
                        const barWidth = Math.round((team.count / most) * 420)
                        const crest = team.crestUrl === null ? null : assets.crestOf(team.crestUrl)
                        return (
                            <div key={team.teamName} style={{ display: 'flex', alignItems: 'center', height: rowHeight, gap: 24 }}>
                                {crest === null
                                    ? <div style={{ display: 'flex', width: 60, height: 60 }} />
                                    : (
                                        // Satori only understands a plain img. next/image can't render here.
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={crest}
                                            width={60}
                                            height={60}
                                            style={{ objectFit: 'contain' }}
                                        />
                                    )}
                                <div style={{ display: 'flex', width: 360, fontSize: 34, fontWeight: 700, color: colours.text }}>
                                    {team.teamName}
                                </div>
                                <div style={{ display: 'flex', width: barWidth, height: 28, borderRadius: 14, background: colours.maroon }} />
                                <div style={{ display: 'flex', fontSize: 36, fontWeight: 700, color: colours.text }}>{String(team.count)}</div>
                            </div>
                        )
                    })}
                </div>
                <Footer text={brand.fundraisingLine} />
            </Frame>
        ),
    }
}

const FIXTURE_ROW_HEIGHT = 84
const FIXTURE_DAY_HEIGHT = 76
const FIXTURE_CREST = 56
const FIXTURE_MIDDLE_WIDTH = 140
const FIXTURE_GAP = 20
/** What is left for each team name once the crests, the middle box and the gaps are placed. */
const FIXTURE_NAME_WIDTH = (IMAGE_WIDTH - PADDING * 2 - FIXTURE_MIDDLE_WIDTH - FIXTURE_CREST * 2 - FIXTURE_GAP * 4) / 2

export function fixturesImage(model: FixturesImageModel, assets: ImageAssets): Sized {
    const games = model.days.reduce((sum, day) => {
        return sum + day.games.length
    }, 0)
    const listHeight = model.days.length * FIXTURE_DAY_HEIGHT + games * FIXTURE_ROW_HEIGHT
    const height = HEADER_HEIGHT + 120 + listHeight + FOOTER_HEIGHT + PADDING

    return {
        height,
        element: (
            <Frame>
                <Header title={model.title} subtitle={model.subtitle} logo={assets.logo} />
                <div style={{ display: 'flex', flexDirection: 'column', padding: `24px ${PADDING}px 0` }}>
                    <div style={{ display: 'flex', height: 120 }}>
                        <Headline text={model.headline} />
                    </div>
                    {model.days.map((day) => {
                        return (
                            <div key={day.label} style={{ display: 'flex', flexDirection: 'column' }}>
                                <div
                                    style={{
                                        display: 'flex',
                                        alignItems: 'flex-end',
                                        height: FIXTURE_DAY_HEIGHT,
                                        paddingBottom: 12,
                                        fontSize: 34,
                                        fontWeight: 700,
                                        color: colours.maroon,
                                    }}
                                >
                                    {day.label}
                                </div>
                                {day.games.map((game) => {
                                    return (
                                        <div
                                            key={`${game.home.name}-${game.away.name}`}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: FIXTURE_GAP,
                                                height: FIXTURE_ROW_HEIGHT,
                                                borderTop: `2px solid ${colours.line}`,
                                            }}
                                        >
                                            <FixtureName name={game.home.name} align="flex-end" />
                                            <FixtureCrest path={game.home.crestUrl} assets={assets} />
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    width: FIXTURE_MIDDLE_WIDTH,
                                                    height: 56,
                                                    borderRadius: 14,
                                                    background: colours.maroon,
                                                    color: colours.onMaroon,
                                                    fontSize: 32,
                                                    fontWeight: 700,
                                                }}
                                            >
                                                {game.middle}
                                            </div>
                                            <FixtureCrest path={game.away.crestUrl} assets={assets} />
                                            <FixtureName name={game.away.name} align="flex-start" />
                                        </div>
                                    )
                                })}
                            </div>
                        )
                    })}
                </div>
                <Footer text={model.footer} />
            </Frame>
        ),
    }
}

function FixtureName({ name, align }: { readonly name: string; readonly align: 'flex-start' | 'flex-end' }) {
    return (
        <div
            style={{
                display: 'flex',
                justifyContent: align,
                width: FIXTURE_NAME_WIDTH,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                fontSize: 32,
                fontWeight: 700,
                color: colours.text,
            }}
        >
            {name}
        </div>
    )
}

function FixtureCrest({ path, assets }: { readonly path: string | null; readonly assets: ImageAssets }) {
    const src = path === null ? null : assets.crestOf(path)
    if (src === null) {
        return <div style={{ display: 'flex', width: FIXTURE_CREST, height: FIXTURE_CREST }} />
    }

    return (
        // Satori only understands a plain img. next/image can't render here.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} width={FIXTURE_CREST} height={FIXTURE_CREST} style={{ objectFit: 'contain' }} />
    )
}

function Frame({ children }: { readonly children: ReactElement | readonly ReactElement[] }) {
    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                width: IMAGE_WIDTH,
                height: '100%',
                background: colours.surface,
                fontFamily: 'sans-serif',
            }}
        >
            {children}
        </div>
    )
}

function Header({ title, subtitle, logo }: {
    readonly title: string
    readonly subtitle: string
    readonly logo: string | null
}) {
    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: 36,
                height: HEADER_HEIGHT,
                padding: `0 ${PADDING}px`,
                background: colours.maroon,
                color: colours.onMaroon,
            }}
        >
            {logo === null
                ? <div style={{ display: 'flex', width: 146, height: 148 }} />
                : (
                    // Satori only understands a plain img. next/image can't render here.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logo} width={146} height={148} />
                )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', fontSize: 54, fontWeight: 700 }}>{title}</div>
                <div style={{ display: 'flex', fontSize: 30, opacity: 0.9 }}>{brand.fundraisingLine}</div>
                <div style={{ display: 'flex', marginTop: 10, fontSize: 32, fontWeight: 700, color: colours.gold }}>{subtitle}</div>
            </div>
        </div>
    )
}

function Headline({ text }: { readonly text: string }) {
    return <div style={{ display: 'flex', alignItems: 'center', fontSize: 58, fontWeight: 700, color: colours.text }}>{text}</div>
}

function Winner({ text }: { readonly text: string }) {
    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                width: '100%',
                height: 90,
                padding: '0 28px',
                borderRadius: 24,
                background: colours.gold,
                color: colours.onGold,
                fontSize: 40,
                fontWeight: 700,
            }}
        >
            {`WINNER · ${text}`}
        </div>
    )
}

function SectionTitle({ text }: { readonly text: string }) {
    return (
        <div style={{ display: 'flex', height: 64, alignItems: 'center', fontSize: 34, fontWeight: 700, color: colours.maroon }}>
            {text}
        </div>
    )
}

function Footer({ text }: { readonly text: string }) {
    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                marginTop: 'auto',
                height: FOOTER_HEIGHT,
                padding: `0 ${PADDING}px`,
                background: colours.subtle,
                color: colours.text,
                fontSize: 28,
            }}
        >
            {text}
        </div>
    )
}

const RUN_GAP = 10
const RUN_SMALL_GRID_MAX = 6
const RUN_MEDIUM_GRID_MAX = 10

interface RunLayout {
    readonly cols: number
    readonly cell: number
    readonly crest: number
    readonly rowHeight: number
}

/** One row up to 6 weeks, then five across up to 10, then eight across, so a whole season still fits. */
function runLayoutFor(weeks: number): RunLayout {
    const cols = weeks <= RUN_SMALL_GRID_MAX ? Math.max(1, weeks) : weeks <= RUN_MEDIUM_GRID_MAX ? 5 : 8
    const room = Math.floor((CONTENT_WIDTH - RUN_GAP * (cols - 1)) / cols)
    // A short run keeps its cells a sensible size. A longer one fills the width, so each row has exactly `cols`.
    const cell = weeks <= RUN_SMALL_GRID_MAX ? Math.min(150, room) : room
    const crest = Math.min(96, cell - 28)
    return { cols, cell, crest, rowHeight: crest + 96 }
}

/** The “My run” card: one player's weeks so far, a crest for each, ticked or crossed. */
export function runImage(model: RunImageModel, assets: ImageAssets): Sized {
    const layout = runLayoutFor(model.weeks.length)
    const rows = Math.ceil(model.weeks.length / layout.cols)
    const gridHeight = rows * layout.rowHeight + (rows - 1) * RUN_GAP
    const height = HEADER_HEIGHT + 24 + 56 + 100 + 64 + gridHeight + 90 + FOOTER_HEIGHT + PADDING

    return {
        height,
        element: (
            <Frame>
                <Header title={model.title} subtitle="My run" logo={assets.logo} />
                <div style={{ display: 'flex', flexDirection: 'column', padding: `24px ${PADDING}px 0` }}>
                    <div style={{ display: 'flex', alignItems: 'center', height: 56, fontSize: 32, fontWeight: 700, color: colours.muted }}>
                        {model.playerName}
                    </div>
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            height: 100,
                            fontSize: 84,
                            fontWeight: 700,
                            color: model.isOut ? '#444444' : colours.maroon,
                        }}
                    >
                        {model.headline}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', height: 64, fontSize: 34, color: colours.text }}>
                        {model.subline}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: RUN_GAP, width: CONTENT_WIDTH }}>
                        {model.weeks.map((week) => {
                            return <RunCell key={week.week} week={week} layout={layout} assets={assets} />
                        })}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', height: 90, fontSize: 38, fontWeight: 700, color: colours.text }}>
                        {model.standingLine}
                    </div>
                </div>
                <Footer text={model.footer} />
            </Frame>
        ),
    }
}

function RunCell({ week, layout, assets }: {
    readonly week: RunWeek
    readonly layout: RunLayout
    readonly assets: ImageAssets
}) {
    const crest = week.crestUrl === null ? null : assets.crestOf(week.crestUrl)

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: layout.cell,
                height: layout.rowHeight,
                padding: '12px 0',
                borderRadius: 16,
                background: week.result === 'out' ? `${colours.maroon}1A` : colours.subtle,
            }}
        >
            {crest === null
                ? <div style={{ display: 'flex', width: layout.crest, height: layout.crest }} />
                : (
                    // Satori only understands a plain img. next/image can't render here.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={crest} width={layout.crest} height={layout.crest} style={{ objectFit: 'contain' }} />
                )}
            <div style={{ display: 'flex', fontSize: 24, color: colours.muted }}>{`Wk ${week.week}`}</div>
            <RunMark result={week.result} />
        </div>
    )
}

/** A tick or a cross, drawn as shapes: the image has no emoji font, and may not have these symbols. */
function RunMark({ result }: { readonly result: RunWeek['result'] }) {
    const fill = result === 'through' ? colours.formWin : result === 'out' ? colours.formLoss : colours.formDraw

    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 38,
                height: 38,
                borderRadius: 19,
                background: fill,
            }}
        >
            {result === 'through'
                ? (
                    <div
                        style={{
                            display: 'flex',
                            width: 10,
                            height: 20,
                            marginTop: -4,
                            borderRight: '4px solid #FFFFFF',
                            borderBottom: '4px solid #FFFFFF',
                            transform: 'rotate(45deg)',
                        }}
                    />
                )
                : null}
            {result === 'out'
                ? (
                    <div style={{ display: 'flex', position: 'relative', width: 22, height: 22 }}>
                        <div style={{ display: 'flex', position: 'absolute', left: 9, top: 0, width: 4, height: 22, background: '#FFFFFF', transform: 'rotate(45deg)' }} />
                        <div style={{ display: 'flex', position: 'absolute', left: 9, top: 0, width: 4, height: 22, background: '#FFFFFF', transform: 'rotate(-45deg)' }} />
                    </div>
                )
                : null}
        </div>
    )
}
