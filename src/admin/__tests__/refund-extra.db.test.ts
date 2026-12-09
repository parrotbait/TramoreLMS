// Created by Claude driven by Eddie Long on 2026-12-09.
//
// Refunding a player who was charged twice, against a real throwaway database.

import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { alerts, auditLog, entries, payments } from '@/db/schema'
import { confirmPayment, startEntry } from '@/payments/service'

import { createTestDatabase } from '../../__tests__/support/database'
import type { TestDatabase } from '../../__tests__/support/database'
import { ENTRY_FEE_CENTS, NOW, environmentOf, fakeGateway, fakeMailer, seedCompetition } from '../../__tests__/support/payments'
import { refundExtraPayment } from '../refund-extra'

let database: TestDatabase

beforeAll(async () => {
    database = await createTestDatabase()
}, 60_000)

afterAll(async () => {
    await database.close()
})

beforeEach(async () => {
    await database.reset()
})

/** Aoife, charged twice for one entry: the second payment came from a page opened before the fix. */
async function chargedTwice() {
    await seedCompetition(database.db)
    const gateway = fakeGateway()
    const environment = environmentOf(database.db, gateway, fakeMailer())
    const started = await startEntry(environment, { displayName: 'Aoife', email: 'aoife@example.ie' })
    if (started.kind !== 'checkout') {
        throw new Error('Expected a checkout')
    }

    const [entry] = await database.db.select().from(entries)
    const entryId = entry?.id ?? ''
    const paidCommand = (sessionId: string) => {
        return {
            kind: 'paid',
            sessionId,
            entryId,
            paymentKind: 'entry',
            amountCents: ENTRY_FEE_CENTS,
            paymentIntentId: `pi_${sessionId}`,
        } as const
    }
    await confirmPayment(environment, paidCommand('cs_test_1'))
    await confirmPayment(environment, paidCommand('cs_test_old_tab'))
    const rows = await database.db.select().from(payments).where(eq(payments.entryId, entryId))
    const first = rows.find((row) => {
        return row.stripeSessionId === 'cs_test_1'
    })
    const second = rows.find((row) => {
        return row.stripeSessionId === 'cs_test_old_tab'
    })

    return { gateway, entryId, firstId: first?.id ?? '', secondId: second?.id ?? '' }
}

async function statusOf(paymentId: string) {
    const [row] = await database.db.select().from(payments).where(eq(payments.id, paymentId))
    return row?.status
}

describe('refundExtraPayment', () => {
    it('refunds the extra payment through Stripe, keeps the entry paid, and closes the alert', async () => {
        const { gateway, entryId, firstId, secondId } = await chargedTwice()
        expect((await database.db.select().from(alerts))[0]?.kind).toBe('payment:duplicatePayment')

        const result = await refundExtraPayment(database.db, gateway, secondId, 'boss@example.ie', 'Charged twice', NOW)

        expect(result).toEqual({ kind: 'refunded', amountCents: ENTRY_FEE_CENTS, entryId })
        expect(gateway.refunds).toEqual(['pi_cs_test_old_tab'])
        expect(gateway.refundKeys).toEqual([`refund-extra:${secondId}`])
        expect(await statusOf(secondId)).toBe('refunded')
        expect(await statusOf(firstId)).toBe('paid')
        const [entry] = await database.db.select().from(entries)
        expect(entry?.status).toBe('active')
        expect((await database.db.select().from(alerts))[0]?.resolvedAt).not.toBeNull()
        expect((await database.db.select().from(auditLog))[0]?.action).toBe('payment.refundExtra')
    })

    it('closes the alert even when the first payment is the one refunded', async () => {
        const { gateway, firstId } = await chargedTwice()

        await refundExtraPayment(database.db, gateway, firstId, 'boss@example.ie', 'Charged twice', NOW)

        expect((await database.db.select().from(alerts))[0]?.resolvedAt).not.toBeNull()
    })

    it('never refunds the only payment, so a player is never left with nothing paid', async () => {
        const { gateway, firstId, secondId } = await chargedTwice()
        await refundExtraPayment(database.db, gateway, secondId, 'boss@example.ie', 'Charged twice', NOW)

        const again = await refundExtraPayment(database.db, gateway, firstId, 'boss@example.ie', 'Charged twice', NOW)

        expect(again).toEqual({ kind: 'onlyPayment' })
        expect(gateway.refunds).toHaveLength(1)
        expect(await statusOf(firstId)).toBe('paid')
    })

    it('refunds only one when two admins press at the same moment, on the two payments', async () => {
        const { gateway, firstId, secondId } = await chargedTwice()

        const results = await Promise.all([
            refundExtraPayment(database.db, gateway, firstId, 'boss@example.ie', 'Charged twice', NOW),
            refundExtraPayment(database.db, gateway, secondId, 'helper@example.ie', 'Charged twice', NOW),
        ])

        expect(results.map((result) => {
            return result.kind
        }).sort()).toEqual(['onlyPayment', 'refunded'])
        expect(gateway.refunds).toHaveLength(1)
    })

    it('refunds once when the same payment is pressed twice', async () => {
        const { gateway, secondId } = await chargedTwice()

        await refundExtraPayment(database.db, gateway, secondId, 'boss@example.ie', 'Charged twice', NOW)
        const again = await refundExtraPayment(database.db, gateway, secondId, 'boss@example.ie', 'Charged twice', NOW)

        expect(again).toEqual({ kind: 'notPaid' })
        expect(gateway.refunds).toHaveLength(1)
    })

    it('puts the payment back to paid when Stripe fails, so it can be tried again', async () => {
        const { gateway, secondId } = await chargedTwice()
        gateway.failNextRefund()

        await expect(refundExtraPayment(database.db, gateway, secondId, 'boss@example.ie', 'Charged twice', NOW)).rejects.toThrow('Stripe is down')

        expect(await statusOf(secondId)).toBe('paid')
        expect(gateway.refunds).toEqual([])
    })
})
