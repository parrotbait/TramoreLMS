// Created by Claude driven by Eddie Long on 2026-11-03.
//
// The player area: Pick, Picks and Standings. Signed-in players only
// (Decision 19). Unpaid people see the payment screen, not the game.

import Link from 'next/link'
import type { ReactNode } from 'react'

import { signOutAction } from '@/auth/actions'
import { EntrySwitcher } from '@/components/EntrySwitcher'
import { PaymentNag, UnpaidReminder } from '@/components/PaymentNag'
import { ResultReveal } from '@/components/ResultReveal'
import { SiteHeader } from '@/components/SiteHeader'
import { SubmitButton } from '@/components/SubmitButton'
import { getDatabase } from '@/db/client'
import { payAction } from '@/payments/actions'
import { openCompetitionForEntries } from '@/payments/service'
import { selectEntryAction } from '@/player/actions'
import { loadPlayerPage } from '@/player/load'
import { settledResultOf } from '@/view-models/pick-screen-extras'

export const dynamic = 'force-dynamic'

const LINKS = [
    { href: '/pick', label: 'Pick' },
    { href: '/picks', label: 'Picks' },
    { href: '/standings', label: 'Standings' },
] as const

export default async function PlayerLayout({ children }: { readonly children: ReactNode }) {
    const page = await loadPlayerPage()
    // One email can hold several players. The home page sends signed-in people here, so link to the entry form.
    const canEnterAnother = page.kind === 'ready'
        && !page.isDemo
        && await openCompetitionForEntries(getDatabase(), new Date()) !== null

    return (
        <>
            <SiteHeader homeHref="/pick" links={page.kind === 'ready' ? LINKS : []} />
            {page.kind === 'ready'
                ? (
                    <div className="bg-maroon">
                        <EntrySwitcher
                            entries={page.paidEntries}
                            selectedId={page.entry.entryId}
                            action={selectEntryAction}
                        />
                    </div>
                )
                : null}
            <main data-dim-while-switching className="mx-auto max-w-5xl space-y-4 px-4 py-4 pb-6">
                {page.kind === 'ready'
                    ? (
                        <>
                            {/* “You’re through!” or “You’re out”, once a week, on whichever page they open first. */}
                            <ResultReveal result={settledResultOf(page.context, page.entry.entryId)} />
                            {page.isDemo
                                ? (
                                    <p className="mx-auto max-w-md rounded-xl border-2 border-gold bg-subtle px-3 py-2 text-center text-sm font-semibold">
                                        This is a demo. Nothing here is real, and no money is taken.
                                    </p>
                                )
                                : null}
                            <div className="mx-auto max-w-md">
                                <UnpaidReminder entries={page.unpaidEntries} payAction={payAction} />
                            </div>
                            {children}
                        </>
                    )
                    : (
                        <div className="mx-auto max-w-md">
                            <PaymentNag gate={page.gate} payAction={payAction} />
                        </div>
                    )}
                <footer className="mx-auto max-w-md space-y-3 pt-4 text-xs text-muted">
                    <div className="flex items-center justify-between gap-2">
                        <span className="truncate">Signed in as {page.session.email}</span>
                        <form action={signOutAction}>
                            <SubmitButton pendingLabel="Signing out…" className="min-h-9 rounded-lg border border-line px-3 font-semibold text-ink">
                                Sign out
                            </SubmitButton>
                        </form>
                    </div>
                    {canEnterAnother
                        ? (
                            <p>
                                Want to sign up another player on this email?{' '}
                                <Link href="/enter" className="font-semibold text-maroon underline">Sign up</Link>
                            </p>
                        )
                        : null}
                </footer>
            </main>
        </>
    )
}
