// Created by Claude driven by Eddie Long on 2026-12-06.
//
// Review every player in a competition, and delete the ones that were only
// tests. Each row says what they paid, so real money is easy to spot.

import { deleteChosenEntriesAction } from '@/admin/actions'
import { isTestPayment } from '@/admin/delete-competition'
import { requireAdmin } from '@/admin/guard'
import { loadAdminCompetition } from '@/admin/load'
import type { PaymentRow } from '@/admin/load'
import { CompetitionNav } from '@/components/admin/CompetitionNav'
import { Card, Field, Submit } from '@/components/admin/ui'
import { PendingLink } from '@/components/PendingLink'
import { formatDublin, formatEuro } from '@/lib/format'

interface CleanupProps {
    readonly params: Promise<{ readonly id: string }>
}

type Money = 'none' | 'test' | 'manual' | 'live'

/** The worst kind of money on an entry: live card payments first, then hand-added, then test. */
function moneyOf(entryPayments: readonly PaymentRow[]): Money {
    const moved = entryPayments.filter((payment) => {
        return payment.status === 'paid' || payment.status === 'refunded'
    })
    if (moved.length === 0) {
        return 'none'
    }

    if (moved.some((payment) => {
        return payment.method === 'stripe' && !isTestPayment(payment)
    })) {
        return 'live'
    }

    return moved.some((payment) => {
        return payment.method !== 'stripe'
    })
        ? 'manual'
        : 'test'
}

const MONEY_LABEL: Readonly<Record<Money, string>> = {
    none: 'No payment taken',
    test: 'Stripe test payment',
    manual: 'Cash or Revolut',
    live: 'LIVE card payment',
}

export default async function CleanupPage({ params }: CleanupProps) {
    // The layout also checks, but a layout is not re-run on every request. Check here, next to the data.
    await requireAdmin()

    const { id } = await params
    const data = await loadAdminCompetition(id)
    const { rows, currentWeek } = data
    const sorted = [...rows.entries].sort((left, right) => {
        return left.createdAt.getTime() - right.createdAt.getTime()
    })

    return (
        <>
            <CompetitionNav competitionId={id} name={rows.competition.name} currentWeek={currentWeek} />

            <Card title={`Delete test players (${sorted.length})`}>
                <p className="text-sm text-muted">
                    Tick the players to delete. Their entry, payments and picks go, and so does their email if they
                    have nothing else. It can’t be undone. A live card payment can’t be deleted.
                </p>
                <p className="text-sm">
                    <PendingLink href={`/admin/c/${id}/entries`} className="font-semibold text-maroon underline">
                        To withdraw and refund a live payment, use Entries
                    </PendingLink>
                </p>

                <form action={deleteChosenEntriesAction.bind(null, id)} className="space-y-4">
                    <ul className="divide-y divide-line rounded-xl border border-line">
                        {sorted.map((entry) => {
                            const money = moneyOf(data.paymentsByEntry.get(entry.id) ?? [])
                            const label = `${entry.displayName}, ${data.emailOf.get(entry.id) ?? ''}`
                            return (
                                <li key={entry.id}>
                                    <label className={`flex items-start gap-3 px-3 py-2 ${money === 'live' ? 'opacity-60' : ''}`}>
                                        <input
                                            type="checkbox"
                                            name="entryId"
                                            value={entry.id}
                                            disabled={money === 'live'}
                                            aria-label={label}
                                            className="mt-1 h-5 w-5 shrink-0"
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-semibold">{entry.displayName}</span>
                                            <span className="block break-all text-xs text-muted">{data.emailOf.get(entry.id)}</span>
                                            <span className="block text-xs text-muted">
                                                {entry.status} · joined {formatDublin(entry.createdAt)}
                                            </span>
                                        </span>
                                        <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${
                                            money === 'live' ? 'bg-maroon text-on-maroon' : 'bg-subtle'
                                        }`}
                                        >
                                            {MONEY_LABEL[money]}
                                            {money === 'live' ? ` ${formatEuro(totalOf(data.paymentsByEntry.get(entry.id) ?? []))}` : ''}
                                        </span>
                                    </label>
                                </li>
                            )
                        })}
                    </ul>

                    <label className="flex items-start gap-2 text-sm">
                        <input type="checkbox" name="manualAreTests" className="mt-0.5 h-5 w-5" />
                        Any cash or Revolut payments on the players I ticked were only tests
                    </label>
                    <Field label="Reason (saved in the audit log)" name="reason" placeholder="For example: test players before launch" />
                    <Field label="Type DELETE to confirm" name="confirm" required />
                    <Submit tone="danger" pendingLabel="Deleting…">Delete the ticked players</Submit>
                </form>
            </Card>
        </>
    )
}

function totalOf(entryPayments: readonly PaymentRow[]): number {
    return entryPayments.reduce((sum, payment) => {
        return sum + payment.amountCents
    }, 0)
}
