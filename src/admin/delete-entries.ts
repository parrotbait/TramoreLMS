// Created by Claude driven by Eddie Long on 2026-12-06.
//
// Deletes chosen entries, for clearing out test players. The admin picks them
// from a list, so a real player is never swept up with the tests.
//
// Real money is protected, as when deleting a competition.
//   - A live Stripe payment always stops it.
//   - Cash, Revolut and other payments need the admin to say they were tests.
// Everything the entry owns goes with it: payments, picks, overrides, reminder
// records. A person left with no entries at all is deleted too, unless they are
// an admin. The audit log keeps a note of who was removed, without emails.

import { inArray } from 'drizzle-orm'

import type { Database } from '@/db/client'
import { entries, payments, people } from '@/db/schema'

import { recordAudit } from './audit'
import { isTestPayment } from './delete-competition'

export interface DeleteEntriesOptions {
    readonly entryIds: readonly string[]
    /** Lower-case emails that are never deleted. The admins. */
    readonly keepEmails: readonly string[]
    /** The admin says any cash or Revolut payments on these entries were only tests. */
    readonly manualPaymentsAreTests: boolean
    readonly actorEmail: string
    readonly reason: string
}

export type DeleteEntriesResult =
    | { readonly kind: 'deleted'; readonly entries: number; readonly people: number }
    | { readonly kind: 'nothingChosen' }
    /** Live Stripe payments are on these entries. They stay. The names say which. */
    | { readonly kind: 'liveMoney'; readonly names: readonly string[] }
    | { readonly kind: 'manualMoney'; readonly names: readonly string[] }

export async function deleteEntries(db: Database, options: DeleteEntriesOptions): Promise<DeleteEntriesResult> {
    if (options.entryIds.length === 0) {
        return { kind: 'nothingChosen' }
    }

    return db.transaction(async (tx) => {
        const chosen = await tx.select().from(entries).where(inArray(entries.id, [...options.entryIds])).for('update')
        if (chosen.length === 0) {
            return { kind: 'nothingChosen' } as const
        }

        const ids = chosen.map((entry) => {
            return entry.id
        })
        const paymentRows = await tx
            .select({
                entryId: payments.entryId,
                method: payments.method,
                status: payments.status,
                stripeSessionId: payments.stripeSessionId,
            })
            .from(payments)
            .where(inArray(payments.entryId, ids))
        const moved = paymentRows.filter((payment) => {
            return payment.status === 'paid' || payment.status === 'refunded'
        })
        const namesOf = (rows: readonly { readonly entryId: string }[]) => {
            const entryIds = new Set(rows.map((row) => {
                return row.entryId
            }))
            return chosen.filter((entry) => {
                return entryIds.has(entry.id)
            }).map((entry) => {
                return entry.displayName
            })
        }

        const live = moved.filter((payment) => {
            return payment.method === 'stripe' && !isTestPayment(payment)
        })
        if (live.length > 0) {
            return { kind: 'liveMoney', names: namesOf(live) } as const
        }

        const manual = moved.filter((payment) => {
            return payment.method !== 'stripe'
        })
        if (manual.length > 0 && !options.manualPaymentsAreTests) {
            return { kind: 'manualMoney', names: namesOf(manual) } as const
        }

        const personIds = [...new Set(chosen.map((entry) => {
            return entry.personId
        }))]

        await tx.delete(payments).where(inArray(payments.entryId, ids))
        await tx.delete(entries).where(inArray(entries.id, ids))

        // A person with nothing left, who is not an admin, goes too. A person who still has
        // an entry somewhere else stays.
        const stillHaveEntries = await tx
            .select({ personId: entries.personId })
            .from(entries)
            .where(inArray(entries.personId, personIds))
        const staying = new Set(stillHaveEntries.map((row) => {
            return row.personId
        }))
        const candidates = await tx
            .select({ id: people.id, email: people.email })
            .from(people)
            .where(inArray(people.id, personIds))
        const keep = new Set(options.keepEmails)
        const removable = candidates.filter((person) => {
            return !staying.has(person.id) && !keep.has(person.email)
        }).map((person) => {
            return person.id
        })
        if (removable.length > 0) {
            await tx.delete(people).where(inArray(people.id, removable))
        }

        await recordAudit(tx, {
            actorEmail: options.actorEmail,
            action: 'entries.delete',
            targetType: 'entry',
            targetId: ids[0] ?? 'none',
            before: {
                entries: chosen.map((entry) => {
                    return {
                        entryId: entry.id,
                        displayName: entry.displayName,
                        status: entry.status,
                        competitionId: entry.competitionId,
                    }
                }),
            },
            after: { entriesDeleted: ids.length, peopleDeleted: removable.length },
            reason: options.reason,
        })

        return { kind: 'deleted', entries: ids.length, people: removable.length } as const
    })
}
