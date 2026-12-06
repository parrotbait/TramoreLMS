// Created by Claude driven by Eddie Long on 2026-12-06.
//
// Where someone who is already signed in goes, instead of the home page or the
// sign-in page. A player goes to the pick screen. An admin who has no entry of
// their own goes to the admin area, as they have nothing to pick.

import { getDatabase } from '@/db/client'
import type { Database } from '@/db/client'
import { entriesForPerson } from '@/entries/queries'

import { safeNextPath } from './rules'
import type { CurrentSession } from './session'

export async function landingPathFor(
    session: CurrentSession,
    next?: string | null,
    db: Database = getDatabase(),
): Promise<string> {
    if (next !== undefined && next !== null && next !== '') {
        return safeNextPath(next, '/pick')
    }

    if (!session.isAdmin) {
        return '/pick'
    }

    const entries = await entriesForPerson(db, session.personId)
    return entries.length === 0 ? '/admin' : '/pick'
}
