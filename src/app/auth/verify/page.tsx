// Created by Claude driven by Eddie Long on 2026-11-01.
//
// The link in the email opens this page. The page signs the player in by
// itself (AutoSignIn submits the form). Signing in is a form submission, not
// the page load, so a scanner that only fetches the page does not sign in.
// Some scanners run the page in a real browser and do sign in. That is why a
// link works any number of times until it runs out (useLink in src/auth/store.ts).

import Link from 'next/link'

import { verifyLinkAction } from '@/auth/actions'
import { AuthCard } from '@/components/AuthCard'
import { AutoSignIn } from '@/components/AutoSignIn'

export const dynamic = 'force-dynamic'

interface VerifyPageProps {
    readonly searchParams: Promise<{ readonly token?: string; readonly next?: string; readonly error?: string }>
}

export default async function VerifyPage({ searchParams }: VerifyPageProps) {
    const params = await searchParams

    if (params.error === 'invalid' || params.token === undefined || params.token === '') {
        return (
            <AuthCard title="That link has expired">
                <p className="text-sm text-muted">
                    Each link works for a short time. Get a new one and use it soon.
                </p>
                <Link href="/signin" className="block min-h-12 rounded-xl bg-maroon px-4 py-3 text-center font-bold text-on-maroon">
                    Get a new link
                </Link>
            </AuthCard>
        )
    }

    return (
        <AuthCard title="Just a moment">
            <AutoSignIn action={verifyLinkAction} token={params.token} next={params.next} />
        </AuthCard>
    )
}
