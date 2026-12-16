// Created by Claude driven by Eddie Long on 2026-11-02.

import Link from 'next/link'

import { currentSession } from '@/auth/session'
import { AuthCard } from '@/components/AuthCard'
import { EntryForm } from '@/components/EntryForm'
import { getDatabase } from '@/db/client'
import { formatEuro } from '@/lib/format'
import { startEntryAction } from '@/payments/actions'
import { openCompetitionForEntries } from '@/payments/service'

export const dynamic = 'force-dynamic'

export default async function EnterPage() {
    const competition = await openCompetitionForEntries(getDatabase(), new Date())

    if (competition === null) {
        return (
            <AuthCard title="Entries are closed">
                <p className="text-sm text-muted">You can’t enter right now.</p>
                <Link href="/signin" className="block min-h-12 rounded-xl bg-maroon px-4 py-3 text-center font-bold text-on-maroon">
                    Already entered? Sign in
                </Link>
            </AuthCard>
        )
    }

    const fee = formatEuro(competition.entryFeeCents)
    // A signed-in player can enter another player, for example their child, on the same email.
    const session = await currentSession()

    return (
        <AuthCard title={`Enter ${competition.name}`}>
            {session === null
                ? (
                    <p className="text-sm text-muted">
                        Entry is {fee}. You pay by card on the next page.
                        There is no password. We email you a link to sign in.
                    </p>
                )
                : (
                    <p className="text-sm text-muted">
                        Entry is {fee}. You pay by card on the next page.
                        Type the new player’s name. They can use your email.
                        Then you can switch between players on the Pick page.
                    </p>
                )}
            <EntryForm
                action={startEntryAction}
                submitLabel={`Continue to pay ${fee}`}
                pendingLabel="Opening payment…"
                defaultEmail={session?.email ?? ''}
            />
            <p className="text-xs text-muted">
                By entering you agree to the <Link href="/rules" className="underline">rules</Link> and the{' '}
                <Link href="/privacy" className="underline">privacy notice</Link>.
            </p>
        </AuthCard>
    )
}
