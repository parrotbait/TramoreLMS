// Created by Claude driven by Eddie Long on 2026-11-02.

'use server'

import { and, eq } from 'drizzle-orm'
import { redirect } from 'next/navigation'

import { currentSession } from '@/auth/session'
import { getDatabase } from '@/db/client'
import { toGameState } from '@/db/game-state'
import { loadCompetitionRows } from '@/db/load'
import { entries } from '@/db/schema'
import { competitionNow } from '@/demo/clock'
import { recordDemoBuyback } from '@/demo/service'
import { computeStandings, isOnlineBuybackAvailable } from '@/engine'
import { isUuid } from '@/lib/ids'

import { goToCheckout, paymentEnvironment } from './checkout-start'
import { holdExpiresAt } from './entry-rules'
import type { EntryFieldError } from './entry-rules'
import { beginCheckout, startEntry } from './service'
import type { BeginCheckoutResult, CheckoutStart } from './service'

export interface EntryFormState {
    readonly values: { readonly displayName: string; readonly email: string }
    readonly errors: Readonly<Partial<Record<'displayName' | 'email', EntryFieldError>>>
    readonly problem: 'nameTaken' | 'alreadyIn' | 'processing' | 'closed' | 'busy' | 'paymentUnavailable' | null
}

export async function startEntryAction(_previous: EntryFormState, formData: FormData): Promise<EntryFormState> {
    const values = {
        displayName: String(formData.get('displayName') ?? ''),
        email: String(formData.get('email') ?? ''),
    }

    let checkout: CheckoutStart
    try {
        const result = await startEntry(await paymentEnvironment(), values)
        switch (result.kind) {
            case 'invalid':
                return { values, errors: result.errors, problem: null }
            case 'nameTaken':
                return { values, errors: {}, problem: 'nameTaken' }
            case 'alreadyIn':
                return { values, errors: {}, problem: 'alreadyIn' }
            case 'processing':
                return { values, errors: {}, problem: 'processing' }
            case 'closed':
                return { values, errors: {}, problem: 'closed' }
            case 'busy':
                return { values, errors: {}, problem: 'busy' }
            case 'checkout':
                checkout = result.checkout
                break
        }
    } catch (error) {
        console.error('Could not start an entry:', error)
        return { values, errors: {}, problem: 'paymentUnavailable' }
    }

    return goToCheckout(checkout)
}

/** The Pay button on the “Finish your payment” screen. */
export async function payAction(formData: FormData) {
    const entryId = String(formData.get('entryId') ?? '')
    const entry = await ownEntry(entryId)
    const isHeld = entry?.status === 'pending' && entry.holdExpiresAt !== null && entry.holdExpiresAt.getTime() > Date.now()
    if (entry === null || !isHeld) {
        redirect('/pick')
    }

    const db = getDatabase()
    await db.update(entries).set({ holdExpiresAt: holdExpiresAt(new Date()) }).where(eq(entries.id, entry.id))
    await goToStarted(await beginCheckout(await paymentEnvironment(), entry.id, 'entry'))
}

/**
 * The buy-back button, for Week 1 losers until an hour before the Week 2 cut-off (rule 3).
 * The admin can record one by hand until the cut-off.
 */
export async function buyBackAction(formData: FormData) {
    const entryId = String(formData.get('entryId') ?? '')
    const entry = await ownEntry(entryId)
    if (entry === null || entry.status !== 'active') {
        redirect('/pick')
    }

    const rows = await loadCompetitionRows(getDatabase(), entry.competitionId)
    const now = competitionNow(rows.competition, new Date())
    const state = toGameState(rows)
    if (!isOnlineBuybackAvailable(state, computeStandings(state, now), now, entry.id)) {
        redirect('/pick')
    }

    // A demo never takes money. The buy-back is recorded at €0 instead.
    if (rows.competition.isDemo) {
        await recordDemoBuyback(getDatabase(), entry.id)
        redirect('/pick')
    }

    await goToStarted(await beginCheckout(await paymentEnvironment(), entry.id, 'buyback'))
}

/**
 * Opens Stripe, unless an earlier payment for this entry turned out to be paid or still going
 * through. Then the pick screen says where things stand, and nobody is charged twice.
 */
async function goToStarted(started: BeginCheckoutResult): Promise<never> {
    switch (started.kind) {
        case 'checkout':
            return goToCheckout(started.checkout)
        case 'alreadyPaid':
        case 'processing':
            redirect('/pick')
    }
}

/** The entry, if it belongs to the signed-in person. */
async function ownEntry(entryId: string) {
    const session = await currentSession()
    if (session === null) {
        redirect('/signin?next=/pick')
    }

    if (!isUuid(entryId)) {
        return null
    }

    const [entry] = await getDatabase()
        .select()
        .from(entries)
        .where(and(eq(entries.id, entryId), eq(entries.personId, session.personId)))

    return entry ?? null
}
