// Created by Claude driven by Eddie Long on 2026-11-22.
//
// Correcting a player's email, for example “gmial.com”. The email belongs to the
// person, so it changes for every entry they have. It never goes into the audit
// log: the log says that it changed, not what it was or what it became.

import { and, eq, isNull, ne, sql } from 'drizzle-orm'

import { normaliseEmail } from '@/auth/rules'
import type { Database } from '@/db/client'
import type { Executor } from '@/db/load'
import { entries, magicLinks, people, sessions } from '@/db/schema'
import { displayNameKey } from '@/lib/display-name'

export type ChangeEmailResult =
    | { readonly kind: 'changed'; readonly email: string }
    | { readonly kind: 'invalid' }
    | { readonly kind: 'same' }
    /** Another player already has that address. Two people cannot share one. */
    | { readonly kind: 'taken' }
    | { readonly kind: 'noPerson' }

export async function changePersonEmail(db: Database, personId: string, rawEmail: string): Promise<ChangeEmailResult> {
    const email = normaliseEmail(rawEmail)
    if (email === null) {
        return { kind: 'invalid' }
    }

    return db.transaction(async (tx) => {
        const [person] = await tx.select().from(people).where(and(eq(people.id, personId), isNull(people.deletedAt)))
        if (person === undefined) {
            return { kind: 'noPerson' } as const
        }

        if (person.email === email) {
            return { kind: 'same' } as const
        }

        const [other] = await tx
            .select({ id: people.id })
            .from(people)
            .where(and(eq(people.email, email), ne(people.id, personId)))
        if (other !== undefined) {
            return { kind: 'taken' } as const
        }

        await tx.update(people).set({ email }).where(eq(people.id, personId))

        return { kind: 'changed', email } as const
    })
}

type EntryRow = typeof entries.$inferSelect

/**
 * A deletion request. The person's email goes, and every entry they had leaves the
 * game for good: it is renamed “Removed player”, marked removed, and no longer counts
 * for any result, count or standings. Their payments stay, for the accounts. They are
 * signed out everywhere. Returns their entries as they were, for the audit log.
 */
export async function removePersonFromGame(tx: Executor, personId: string, now: Date): Promise<readonly EntryRow[]> {
    const before = await tx.select().from(entries).where(eq(entries.personId, personId))

    // Out of the game: an unpaid hold ends, and a paid entry is withdrawn. Neither holds a name.
    await tx.update(entries)
        .set({
            displayName: 'Removed player',
            displayNameKey: displayNameKey('Removed player'),
            removedAt: now,
            holdExpiresAt: null,
            status: sql`case
                when ${entries.status} = 'pending' then 'expired'::entry_status
                when ${entries.status} = 'active' then 'withdrawn'::entry_status
                else ${entries.status} end`,
        })
        .where(eq(entries.personId, personId))
    await tx.update(people)
        .set({ email: `removed-${personId}@removed.invalid`, deletedAt: now })
        .where(eq(people.id, personId))
    await tx.delete(sessions).where(eq(sessions.personId, personId))
    await tx.delete(magicLinks).where(eq(magicLinks.personId, personId))

    return before
}
