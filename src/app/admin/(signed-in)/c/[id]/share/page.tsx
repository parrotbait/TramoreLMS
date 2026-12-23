// Created by Claude driven by Eddie Long on 2026-11-04.
//
// Everything for the WhatsApp group, in the order a week goes: the week-open message,
// the reminder, the picks message and image, and the results message and standings image
// (Decisions 11 and 16).

import { requireAdmin } from '@/admin/guard'
import { CompetitionNav } from '@/components/admin/CompetitionNav'
import { CopyText, ImageActions } from '@/components/admin/ShareActions'
import { Card } from '@/components/admin/ui'
import { PendingLink } from '@/components/PendingLink'
import { loadShareData, weekParam } from '@/share/load'
import { picksClosedText, weekResultsText, weekStartText } from '@/share/messages'
import { reminderText } from '@/share/models'
import { latestRevealedWeek } from '@/view-models/picks-reveal'

interface SharePageProps {
    readonly params: Promise<{ readonly id: string }>
    readonly searchParams: Promise<{ readonly week?: string }>
}

export default async function SharePage({ params, searchParams }: SharePageProps) {
    // The layout also checks, but a layout is not re-run on every request. Check here, next to the data.
    await requireAdmin()

    const { id } = await params
    const { data, settings } = await loadShareData(id)
    const { rows, currentWeek, standings } = data
    const highest = rows.weeks.length
    const requestedWeek = (await searchParams).week
    // The reminder is for the week still open for picks. The picks image is for the
    // latest week that has locked, as picks stay hidden until the cut-off.
    const reminderWeek = weekParam(requestedWeek, currentWeek ?? 1, highest)
    const pickWeek = weekParam(requestedWeek, latestRevealedWeek(data.context, currentWeek ?? 1), highest)
    // The standings follow the week being played once any of its results is in. Before
    // that, they are for the last finished week.
    const playingWeek = standings.lastSettledWeek + 1
    const isPlayingWeekUnderWay = playingWeek <= highest && [...standings.entries.values()].some((standing) => {
        return standing.weeks.some((entryWeek) => {
            return entryWeek.week === playingWeek && entryWeek.outcome !== 'pending'
        })
    })
    const settledWeek = isPlayingWeekUnderWay ? playingWeek : Math.max(1, standings.lastSettledWeek)
    const isSoFar = standings.lastSettledWeek < settledWeek
    const base = `/admin/c/${id}/share`
    const stamp = rows.competition.name.replace(/[^\w-]+/g, '-')
    const picksText = picksClosedText(data.context, settings, pickWeek)
    const resultsText = weekResultsText(data.context, settings, settledWeek)

    return (
        <>
            <CompetitionNav competitionId={id} name={rows.competition.name} currentWeek={currentWeek} />

            <Card title={`Week ${reminderWeek} is open`}>
                <p className="text-sm text-muted">The games and the cut-off. Post it when the week opens.</p>
                <CopyText text={weekStartText(data.context, settings, reminderWeek)} label="Copy message" />
                <SharePreview src={`${base}/fixtures.png?week=${reminderWeek}`} alt={`Week ${reminderWeek} games`} />
                <ImageActions src={`${base}/fixtures.png?week=${reminderWeek}`} fileName={`${stamp}-week-${reminderWeek}-games.png`} />
            </Card>

            <Card title={`Reminder for Week ${reminderWeek}`}>
                <p className="text-sm text-muted">Counts only, no names. Paste it into the WhatsApp group before the cut-off.</p>
                <CopyText text={reminderText(data.context, settings, reminderWeek)} />
                <WeekLinks base={base} current={reminderWeek} highest={currentWeek ?? 1} />
            </Card>

            <Card title={`Week ${pickWeek} picks`}>
                <p className="text-sm text-muted">Players per team, no names. Shows nothing until the cut-off.</p>
                {picksText === null
                    ? <p className="text-sm text-muted">The message shows here after the cut-off.</p>
                    : <CopyText text={picksText} label="Copy message" />}
                <SharePreview src={`${base}/picks.png?week=${pickWeek}`} alt={`Week ${pickWeek} picks`} />
                <ImageActions src={`${base}/picks.png?week=${pickWeek}`} fileName={`${stamp}-week-${pickWeek}-picks.png`} />
                <WeekLinks base={base} current={pickWeek} highest={currentWeek ?? 1} />
            </Card>

            <Card title={isSoFar ? `Week ${settledWeek} standings so far` : `Standings after Week ${settledWeek}`}>
                {isSoFar
                    ? <p className="text-sm text-muted">This week isn’t finished. The image shows it so far.</p>
                    : null}
                {resultsText === null
                    ? <p className="text-sm text-muted">The results message shows here when every game in the week is done.</p>
                    : <CopyText text={resultsText} label="Copy message" />}
                <SharePreview src={`${base}/status.png?week=${settledWeek}`} alt={`Standings after Week ${settledWeek}`} />
                <ImageActions src={`${base}/status.png?week=${settledWeek}`} fileName={`${stamp}-week-${settledWeek}-standings.png`} />
            </Card>
        </>
    )
}

/** The images are private and made on each request, so next/image has nothing to optimise. */
function SharePreview({ src, alt }: { readonly src: string; readonly alt: string }) {
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="w-full max-w-md rounded-xl border border-line" />
    )
}

function WeekLinks({ base, current, highest }: {
    readonly base: string
    readonly current: number
    readonly highest: number
}) {
    if (highest <= 1) {
        return null
    }

    return (
        <nav className="flex flex-wrap gap-1 text-sm">
            {Array.from({ length: highest }, (_, index) => {
                const number = index + 1
                return (
                    <PendingLink
                        key={number}
                        href={`${base}?week=${number}`}
                        className={`rounded-lg border px-2 py-1 ${number === current ? 'border-maroon bg-maroon text-on-maroon' : 'border-line bg-surface'}`}
                    >
                        W{number}
                    </PendingLink>
                )
            })}
        </nav>
    )
}
