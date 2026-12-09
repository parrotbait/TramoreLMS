// Created by Claude driven by Eddie Long on 2026-12-09.
//
// Refunds a second payment for the same thing, for example a player charged twice
// for one entry. The entry stays paid by the other payment, so it can never leave
// a player with nothing paid.
//
// The order matters. The payment is marked refunded first, under a lock, and only
// then is Stripe asked. So two admins pressing at once, on the two payments, can't
// refund both. If Stripe refuses, the mark is undone. Stripe is given a key for the
// refund, so asking twice never refunds twice.

import { and, eq, inArray, isNull, ne } from 'drizzle-orm'

import type { Database } from '@/db/client'
import { alerts, payments } from '@/db/schema'
import type { PaymentGateway } from '@/payments/stripe'

import { recordAudit } from './audit'

export type RefundExtraResult =
    | { readonly kind: 'refunded'; readonly amountCents: number; readonly entryId: string }
    | { readonly kind: 'noPayment' }
    /** Only Stripe payments can be refunded here. Cash and Revolut are handed back by hand. */
    | { readonly kind: 'notStripe' }
    | { readonly kind: 'notPaid' }
    /** There is no other paid payment for the same thing, so this one is not extra. */
    | { readonly kind: 'onlyPayment' }

export async function refundExtraPayment(
    db: Database,
    gateway: PaymentGateway,
    paymentId: string,
    actorEmail: string,
    reason: string,
    now: Date,
): Promise<RefundExtraResult> {
    const marked = await db.transaction(async (tx) => {
        const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for('update')
        if (payment === undefined) {
            return { kind: 'noPayment' } as const
        }

        if (payment.method !== 'stripe' || payment.stripePaymentIntentId === null) {
            return { kind: 'notStripe' } as const
        }

        if (payment.status !== 'paid') {
            return { kind: 'notPaid' } as const
        }

        const [other] = await tx
            .select({ id: payments.id })
            .from(payments)
            .where(and(
                eq(payments.entryId, payment.entryId),
                eq(payments.kind, payment.kind),
                eq(payments.status, 'paid'),
                ne(payments.id, payment.id),
            ))
            .for('update')
        if (other === undefined) {
            return { kind: 'onlyPayment' } as const
        }

        await tx.update(payments).set({ status: 'refunded', refundedAt: now }).where(eq(payments.id, payment.id))

        return { kind: 'marked', payment } as const
    })
    if (marked.kind !== 'marked') {
        return marked
    }

    const { payment } = marked
    try {
        await gateway.refund(payment.stripePaymentIntentId ?? '', `refund-extra:${payment.id}`)
    } catch (error) {
        await db.update(payments).set({ status: 'paid', refundedAt: null }).where(eq(payments.id, payment.id))
        throw error
    }

    await db.transaction(async (tx) => {
        await recordAudit(tx, {
            actorEmail,
            action: 'payment.refundExtra',
            targetType: 'entry',
            targetId: payment.entryId,
            before: { paymentId: payment.id, kind: payment.kind, amountCents: payment.amountCents, status: 'paid' },
            after: { status: 'refunded' },
            reason,
        })
        // The alert about the double payment is dealt with, whichever of the two was refunded.
        const sessions = await tx
            .select({ sessionId: payments.stripeSessionId })
            .from(payments)
            .where(and(eq(payments.entryId, payment.entryId), eq(payments.kind, payment.kind)))
        const alertKind = payment.kind === 'entry' ? 'duplicatePayment' : 'duplicateBuyback'
        const keys = sessions.flatMap((row) => {
            return row.sessionId === null ? [] : [`payment:${alertKind}:${row.sessionId}`]
        })
        if (keys.length > 0) {
            await tx.update(alerts)
                .set({ resolvedAt: now })
                .where(and(inArray(alerts.key, keys), isNull(alerts.resolvedAt)))
        }
    })

    return { kind: 'refunded', amountCents: payment.amountCents, entryId: payment.entryId }
}
