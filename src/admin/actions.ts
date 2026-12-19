// Created by Claude driven by Eddie Long on 2026-11-04.
//
// Admin actions. Each one checks for an admin on the server, writes the
// change and its audit entry in one transaction, and returns to the page
// with a notice or an error.

'use server'

import { and, eq, inArray, isNull, ne } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { requestSignInLink } from '@/auth/flows'
import { parseAdminEmails } from '@/auth/rules'
import { authEnvironment, siteUrl } from '@/auth/session'
import { createLink } from '@/auth/store'
import type { Database } from '@/db/client'
import { getDatabase } from '@/db/client'
import { createCompetition, replaceSchedule } from '@/db/competitions'
import { toGameState } from '@/db/game-state'
import { loadCompetitionRows } from '@/db/load'
import type { Executor } from '@/db/load'
import { describeScheduleProblems, planCompetition, scheduleProblems } from '@/db/plan-competition'
import {
    alerts,
    competitions,
    entries,
    fixtures,
    payments,
    people,
    pickOverrides,
    weeks,
} from '@/db/schema'
import { competitionNow } from '@/demo/clock'
import { computeStandings, isBuybackAvailable } from '@/engine'
import { addedEntryEmail } from '@/email/templates'
import { mailerFromEnv } from '@/email/mailer'
import { fetchFootballData } from '@/feeds/football-data'
import { displayNameKey } from '@/lib/display-name'
import { formatEuro } from '@/lib/format'
import { isUuid } from '@/lib/ids'
import { validateEntryForm } from '@/payments/entry-rules'
import { notifyAdminsOfSignUp } from '@/payments/sign-up-notice'
import { openCompetitionForEntries } from '@/payments/service'
import { gatewayFromEnv } from '@/payments/stripe'

import { recordAudit, requiredReason } from './audit'
import { deleteDraftCompetition } from './delete-competition'
import { deleteEntries } from './delete-entries'
import { refundExtraPayment } from './refund-extra'
import type { RefundExtraResult } from './refund-extra'
import { checkCutoffMove, isOwnEntry, parseDublinDateTime, parseEuro, parseFixtureOverride, seasonOf, withdrawalWeek } from './forms'
import { changePersonEmail, removePersonFromGame } from './people'
import { setPickForEntry } from './picks'
import type { SetPickResult } from './picks'
import { requireAdmin } from './guard'

const MANUAL_METHODS = ['cash', 'revolut', 'other'] as const

/** Like the welcome email: 24 hours, as people often open it later. */
const ADDED_LINK_TTL_MS = 24 * 60 * 60 * 1000

type ManualMethod = (typeof MANUAL_METHODS)[number]

// ── Competitions ─────────────────────────────────────────────────────────

export async function createCompetitionAction(formData: FormData) {
    const admin = await requireAdmin()
    const season = seasonOf(new Date())
    const name = text(formData, 'name') || `Last Man Standing ${season}/${String(season + 1).slice(2)}`
    const startMatchday = Number(text(formData, 'startMatchday'))
    const entryFeeCents = parseEuro(text(formData, 'entryFee'))
    const buybackFeeCents = parseEuro(text(formData, 'buybackFee'))
    const prizeCents = parseEuro(text(formData, 'prize'))
    if (!Number.isInteger(startMatchday) || startMatchday < 1 || startMatchday > 38) {
        back('/admin', 'error', 'Enter the start matchday, a number from 1 to 38.')
    }

    if (entryFeeCents === null || buybackFeeCents === null || prizeCents === null) {
        back('/admin', 'error', 'Enter the fees and prize in euro, for example 10 or 10.50.')
    }

    const token = process.env['FOOTBALL_DATA_TOKEN'] ?? ''
    if (token === '') {
        back('/admin', 'error', 'FOOTBALL_DATA_TOKEN is not set, so the fixtures cannot be loaded.')
    }

    const plan = planCompetition(await fetchFootballData(token, season), startMatchday)
    const problems = scheduleProblems(plan)
    if (problems.length > 0) {
        back('/admin', 'error', describeScheduleProblems(problems))
    }

    const db = getDatabase()
    const competitionId = await createCompetition(db, {
        name,
        season,
        startMatchday,
        entryFeeCents,
        buybackFeeCents,
        prizeCents,
    }, plan)
    await recordAudit(db, {
        actorEmail: admin.email,
        action: 'competition.create',
        targetType: 'competition',
        targetId: competitionId,
        after: { name, startMatchday, entryFeeCents, buybackFeeCents, prizeCents },
        reason: 'New competition',
    })

    back(`/admin/c/${competitionId}/settings`, 'notice', `Created “${name}”: ${plan.weeks.length} weeks, ${plan.fixtures.length} fixtures.`)
}

export async function updateCompetitionAction(competitionId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(competitionId)
    const page = `/admin/c/${competitionId}/settings`
    const db = getDatabase()
    const rows = await loadCompetitionRows(db, competitionId)
    const before = rows.competition

    const name = text(formData, 'name') || before.name
    const entryFeeCents = parseEuro(text(formData, 'entryFee'))
    const buybackFeeCents = parseEuro(text(formData, 'buybackFee'))
    const prizeCents = parseEuro(text(formData, 'prize'))
    const showRaised = formData.get('showRaised') === 'on'
    const startMatchday = Number(text(formData, 'startMatchday') || before.startMatchday)
    if (entryFeeCents === null || buybackFeeCents === null || prizeCents === null) {
        back(page, 'error', 'Enter the fees and prize in euro, for example 10 or 10.50.')
    }

    const weekOne = rows.weeks.find((week) => {
        return week.number === 1
    })
    const weekOneCutoff = weekOne?.cutoffAt ?? null
    const hasStarted = weekOneCutoff !== null && weekOneCutoff.getTime() <= Date.now()
    const isMoneyChanged = entryFeeCents !== before.entryFeeCents
        || buybackFeeCents !== before.buybackFeeCents
        || prizeCents !== before.prizeCents
    if (hasStarted && isMoneyChanged) {
        back(page, 'error', 'The fees and prize are fixed once Week 1 has locked.')
    }

    const isStartChanged = startMatchday !== before.startMatchday
    if (isStartChanged && before.status !== 'draft') {
        back(page, 'error', 'The start matchday can only change while the competition is a draft.')
    }

    const plan = isStartChanged
        ? planCompetition(await fetchFootballData(process.env['FOOTBALL_DATA_TOKEN'] ?? '', before.season), startMatchday)
        : null
    const problems = plan === null ? [] : scheduleProblems(plan)
    if (problems.length > 0) {
        back(`/admin/c/${competitionId}/settings`, 'error', describeScheduleProblems(problems))
    }

    await db.transaction(async (tx) => {
        await tx.update(competitions)
            .set({ name, entryFeeCents, buybackFeeCents, prizeCents, showRaised, startMatchday })
            .where(eq(competitions.id, competitionId))
        if (plan !== null) {
            await replaceSchedule(tx, competitionId, plan)
        }

        await recordAudit(tx, {
            actorEmail: admin.email,
            action: 'competition.update',
            targetType: 'competition',
            targetId: competitionId,
            before: pickFields(before, ['name', 'entryFeeCents', 'buybackFeeCents', 'prizeCents', 'showRaised', 'startMatchday']),
            after: { name, entryFeeCents, buybackFeeCents, prizeCents, showRaised, startMatchday },
            reason: 'Settings changed',
        })
    })

    back(page, 'notice', 'Settings saved.')
}

export async function setEntriesOpenAction(competitionId: string, open: boolean) {
    const admin = await requireAdmin()
    requireId(competitionId)
    const db = getDatabase()
    const [before] = await db.select().from(competitions).where(eq(competitions.id, competitionId))
    if (before === undefined) {
        back('/admin', 'error', 'No such competition.')
    }

    if (before.isDemo) {
        back(`/admin/c/${competitionId}/settings`, 'error', 'A demo never takes entries. Add guests on the Demo page.')
    }

    // One competition takes entries at a time, so the home page and /enter
    // can never quietly switch to a different one.
    if (open) {
        const other = await openCompetitionForEntries(db, new Date())
        if (other !== null && other.id !== competitionId) {
            back(`/admin/c/${competitionId}/settings`, 'error', `Close entries on “${other.name}” first. Only one competition can take entries at a time.`)
        }
    }

    // A draft becomes open. So does a competition wrongly marked finished before
    // it had any players, which an earlier version of the tick did.
    const anyEntry = open && before.status === 'finished'
        ? await db.select({ id: entries.id }).from(entries).where(eq(entries.competitionId, competitionId)).limit(1)
        : []
    const hasNoEntries = open && before.status === 'finished' && anyEntry.length === 0
    const status = open && (before.status === 'draft' || hasNoEntries) ? 'open' : before.status
    await db.transaction(async (tx) => {
        await tx.update(competitions).set({ entriesOpen: open, status }).where(eq(competitions.id, competitionId))
        await recordAudit(tx, {
            actorEmail: admin.email,
            action: open ? 'competition.openEntries' : 'competition.closeEntries',
            targetType: 'competition',
            targetId: competitionId,
            before: { entriesOpen: before.entriesOpen, status: before.status },
            after: { entriesOpen: open, status },
            reason: open ? 'Entries opened' : 'Entries closed',
        })
    })

    back(`/admin/c/${competitionId}/settings`, 'notice', open ? 'Entries are open.' : 'Entries are closed.')
}

/**
 * Switches a competition off. It goes back to a draft and stops taking entries.
 * The tick, the reminder emails and the entry page only look at open and
 * running competitions, so all of them leave it alone. Nothing is deleted.
 * Open entries on the settings page to switch it on again.
 *
 * A competition with players in it needs DEACTIVATE typed as a confirmation.
 */
export async function deactivateCompetitionAction(competitionId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(competitionId)
    const page = `/admin/c/${competitionId}/settings`
    const db = getDatabase()
    const [before] = await db.select().from(competitions).where(eq(competitions.id, competitionId))
    if (before === undefined) {
        back('/admin', 'error', 'No such competition.')
    }

    if (before.isDemo) {
        back(page, 'error', 'This is a demo. Remove it on the Demo page.')
    }

    if (before.status === 'draft' || before.status === 'finished') {
        back(page, 'error', `This competition is already ${before.status === 'draft' ? 'a draft' : 'finished'}.`)
    }

    const players = await db.select({ id: entries.id }).from(entries).where(and(
        eq(entries.competitionId, competitionId),
        inArray(entries.status, ['pending', 'active']),
    ))
    if (players.length > 0 && text(formData, 'confirm') !== 'DEACTIVATE') {
        back(page, 'error', `This competition has ${players.length} player${players.length === 1 ? '' : 's'}. Type DEACTIVATE to switch it off.`)
    }

    const reason = requiredReason(formData.get('reason')) ?? 'Deactivated'
    await db.transaction(async (tx) => {
        await tx.update(competitions)
            .set({ status: 'draft', entriesOpen: false })
            .where(eq(competitions.id, competitionId))
        await recordAudit(tx, {
            actorEmail: admin.email,
            action: 'competition.deactivate',
            targetType: 'competition',
            targetId: competitionId,
            before: { status: before.status, entriesOpen: before.entriesOpen },
            after: { status: 'draft', entriesOpen: false },
            reason,
        })
    })

    back('/admin', 'notice', `“${before.name}” is switched off.`)
}

/**
 * Deletes a draft, for example one made by mistake or used for testing. An empty
 * draft always goes. A draft with entries goes only if every payment was a Stripe
 * test payment. Real money keeps the competition. DELETE must be typed.
 */
export async function deleteCompetitionAction(competitionId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(competitionId)
    const page = `/admin/c/${competitionId}/settings`
    if (text(formData, 'confirm') !== 'DELETE') {
        back(page, 'error', 'Type DELETE to confirm.')
    }

    const reason = requiredReason(formData.get('reason')) ?? 'Deleted'
    const result = await deleteDraftCompetition(
        getDatabase(),
        competitionId,
        admin.email,
        reason,
        {
            manualPaymentsAreTests: formData.get('manualAreTests') === 'on',
            keepEmails: [...parseAdminEmails(process.env['ADMIN_EMAILS'])],
        },
    )
    switch (result.kind) {
        case 'noCompetition':
            back('/admin', 'error', 'No such competition.')
        case 'demo':
            back(page, 'error', 'This is a demo. Remove it on the Demo page.')
        case 'notDraft':
            back(page, 'error', 'Only a draft can be deleted. Deactivate it first.')
        case 'liveMoney':
            back(page, 'error', `${result.paymentCount} live Stripe payment${result.paymentCount === 1 ? '' : 's'} took real money, so this competition can’t be deleted. Withdraw and refund those entries first.`)
        case 'manualMoney':
            back(page, 'error', `${result.paymentCount} payment${result.paymentCount === 1 ? ' was' : 's were'} added by hand (cash or Revolut). Tick the box to say they were only tests, then try again.`)
        case 'deleted':
            back('/admin', 'notice', `“${result.name}” is deleted${result.entryCount === 0 ? '' : ` with ${result.entryCount} test ${result.entryCount === 1 ? 'entry' : 'entries'}`}.`)
    }
}

// ── Entries ──────────────────────────────────────────────────────────────

/**
 * A player who paid cash or Revolut (Decision 18). They get an email with a
 * sign-in link. If the email fails, the entry stays and the admin is told.
 */
export async function addEntryAction(competitionId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(competitionId)
    const page = `/admin/c/${competitionId}/entries`
    const form = validateEntryForm({ displayName: text(formData, 'displayName'), email: text(formData, 'email') })
    const method = manualMethod(formData)
    if (!form.ok) {
        back(page, 'error', 'Check the name (up to 20 characters) and the email address.')
    }

    if (method === null) {
        back(page, 'error', 'Choose how they paid.')
    }

    const db = getDatabase()
    const [competition] = await db.select().from(competitions).where(eq(competitions.id, competitionId))
    if (competition === undefined) {
        back('/admin', 'error', 'No such competition.')
    }

    const amountCents = amountOrDefault(formData, competition.entryFeeCents)
    if (amountCents === null) {
        back(page, 'error', 'Enter the amount they paid in euro, for example 10 or 20.')
    }

    const added = await db.transaction(async (tx) => {
        await tx.insert(people).values({ email: form.email })
            .onConflictDoUpdate({ target: people.email, set: { deletedAt: null } })
        const [person] = await tx.select({ id: people.id }).from(people).where(eq(people.email, form.email))
        if (person === undefined) {
            throw new Error('Could not save the person.')
        }

        const [entry] = await tx.insert(entries).values({
            competitionId,
            personId: person.id,
            displayName: form.displayName,
            displayNameKey: displayNameKey(form.displayName),
            status: 'active',
        }).onConflictDoNothing().returning({ id: entries.id })
        if (entry === undefined) {
            return null
        }

        await tx.insert(payments).values({
            entryId: entry.id,
            kind: 'entry',
            method,
            status: 'paid',
            amountCents,
            note: text(formData, 'note') || null,
        })
        await recordAudit(tx, {
            actorEmail: admin.email,
            action: 'entry.addManual',
            targetType: 'entry',
            targetId: entry.id,
            after: { displayName: form.displayName, method, amountCents },
            reason: text(formData, 'note') || `Paid by ${method}`,
        })

        return { entryId: entry.id, personId: person.id }
    })

    if (added === null) {
        back(page, 'error', `Someone has already entered as “${form.displayName}”.`)
    }

    // The admins hear about every sign-up, including the ones added here. It never throws.
    await notifyAdminsOfSignUp(
        { db, mailer: mailerFromEnv(), siteUrl: siteUrl(), adminEmails: process.env['ADMIN_EMAILS'] },
        { entryId: added.entryId, method, amountCents },
    )

    const isEmailSent = await sendAddedEntryEmail(added.personId, form.email, competition.name, form.displayName)
    if (!isEmailSent) {
        back(page, 'notice', `Added “${form.displayName}”, but the email could not be sent. Tell them to sign in at /signin with ${form.email}.`)
    }

    back(page, 'notice', `Added “${form.displayName}”. We emailed ${form.email} a sign-in link.`)
}

/**
 * Corrects a mistyped email, for every entry the person has. We send a sign-in link to the
 * new address, so they can get in at once. The audit log says that it changed, not what it was.
 */
export async function changeEmailAction(entryId: string, formData: FormData) {
    const admin = await requireAdmin()
    const entry = await entryOrBack(entryId)
    const page = `/admin/c/${entry.competitionId}/entries`
    const reason = requiredReason(formData.get('reason'))
    if (reason === null) {
        back(page, 'error', 'Give a reason, for example “mistyped gmial.com”.')
    }

    const result = await changePersonEmail(getDatabase(), entry.personId, text(formData, 'email'))
    if (result.kind !== 'changed') {
        back(page, 'error', changeEmailMessage(result.kind))
    }

    await recordAudit(getDatabase(), {
        actorEmail: admin.email,
        action: 'person.changeEmail',
        targetType: 'person',
        targetId: entry.personId,
        before: { clickedEntryId: entry.id, displayName: entry.displayName, competitionId: entry.competitionId },
        after: { emailChanged: true },
        reason,
    })
    await requestSignInLink(await authEnvironment(), result.email, 'signin', '/pick')

    back(page, 'notice', `Email corrected. We sent “${entry.displayName}” a sign-in link at the new address.`)
}

function changeEmailMessage(kind: 'invalid' | 'same' | 'taken' | 'noPerson'): string {
    switch (kind) {
        case 'invalid':
            return 'That doesn’t look like an email address.'
        case 'same':
            return 'That is already their email.'
        case 'taken':
            return 'Another player already has that email. Two people can’t share one.'
        case 'noPerson':
            return 'That person’s details have been removed.'
    }
}

export async function renameEntryAction(entryId: string, formData: FormData) {
    const admin = await requireAdmin()
    const db = getDatabase()
    const entry = await entryOrBack(entryId)
    const page = `/admin/c/${entry.competitionId}/entries`
    const reason = requiredReason(formData.get('reason'))
    const form = validateEntryForm({ displayName: text(formData, 'displayName'), email: 'admin@example.ie' })
    if (!form.ok || reason === null) {
        back(page, 'error', 'Enter a valid new name (up to 20 characters) and a reason.')
    }

    const key = displayNameKey(form.displayName)
    const [clash] = await db.select({ id: entries.id }).from(entries).where(and(
        eq(entries.competitionId, entry.competitionId),
        eq(entries.displayNameKey, key),
        inArray(entries.status, ['pending', 'active']),
        ne(entries.id, entryId),
    ))
    if (clash !== undefined) {
        back(page, 'error', `“${form.displayName}” is already taken.`)
    }

    await db.transaction(async (tx) => {
        await tx.update(entries)
            .set({ displayName: form.displayName, displayNameKey: key })
            .where(eq(entries.id, entryId))
        await recordAudit(tx, {
            actorEmail: admin.email,
            action: 'entry.rename',
            targetType: 'entry',
            targetId: entryId,
            before: { displayName: entry.displayName },
            after: { displayName: form.displayName },
            reason,
        })
    })

    back(page, 'notice', `Renamed “${entry.displayName}” to “${form.displayName}”.`)
}

/**
 * Takes an entry out of the game from the next week that has not locked.
 * Before the Week 1 cut-off, the entry fee can be refunded too (Decision 18).
 * Stripe refunds go through Stripe. Cash and Revolut refunds are recorded,
 * and the admin hands the money back.
 */
export async function withdrawEntryAction(entryId: string, formData: FormData) {
    const admin = await requireAdmin()
    const entry = await entryOrBack(entryId)
    const page = `/admin/c/${entry.competitionId}/entries`
    const reason = requiredReason(formData.get('reason'))
    if (reason === null) {
        back(page, 'error', 'Give a reason for the withdrawal.')
    }

    if (entry.status === 'withdrawn') {
        back(page, 'error', `“${entry.displayName}” is already withdrawn.`)
    }

    const db = getDatabase()
    const rows = await loadCompetitionRows(db, entry.competitionId)
    const now = competitionNow(rows.competition, new Date())
    const fromWeek = withdrawalWeek(toGameState(rows).weeks, now)
    const wantsRefund = formData.get('refund') === 'on'
    if (wantsRefund && fromWeek > 1) {
        back(page, 'error', 'Refunds can only be recorded here before the Week 1 cut-off.')
    }

    const paid = await db.select().from(payments).where(and(eq(payments.entryId, entryId), eq(payments.status, 'paid')))
    if (wantsRefund) {
        const gateway = gatewayFromEnv()
        for (const payment of paid) {
            if (payment.method === 'stripe' && payment.stripePaymentIntentId !== null) {
                await gateway.refund(payment.stripePaymentIntentId)
            }
        }
    }

    await db.transaction(async (tx) => {
        await tx.update(entries)
            .set({ status: 'withdrawn', holdExpiresAt: null, withdrawnFromWeek: fromWeek })
            .where(eq(entries.id, entryId))
        if (wantsRefund && paid.length > 0) {
            await tx.update(payments)
                .set({ status: 'refunded', refundedAt: now })
                .where(inArray(payments.id, paid.map((payment) => {
                    return payment.id
                })))
        }

        await recordAudit(tx, {
            actorEmail: admin.email,
            action: wantsRefund ? 'entry.withdrawAndRefund' : 'entry.withdraw',
            targetType: 'entry',
            targetId: entryId,
            before: { status: entry.status },
            after: { status: 'withdrawn', withdrawnFromWeek: fromWeek, refunded: wantsRefund },
            reason,
        })
    })

    await flagOwnEntry(db, admin.email, entry, wantsRefund ? 'withdrew and refunded themselves' : 'withdrew themselves')

    const refundNote = wantsRefund ? ' Refunded.' : ''
    back(page, 'notice', `“${entry.displayName}” is withdrawn from Week ${fromWeek}.${refundNote}`)
}

/** A Week 1 loser who paid the buy-back by cash or Revolut (rule 3). */
export async function recordBuybackAction(entryId: string, formData: FormData) {
    const admin = await requireAdmin()
    const entry = await entryOrBack(entryId)
    const page = `/admin/c/${entry.competitionId}/entries`
    const method = manualMethod(formData)
    if (method === null) {
        back(page, 'error', 'Choose how they paid the buy-back.')
    }

    const db = getDatabase()
    const rows = await loadCompetitionRows(db, entry.competitionId)
    const now = competitionNow(rows.competition, new Date())
    const state = toGameState(rows)
    if (!isBuybackAvailable(state, computeStandings(state, now), now, entryId)) {
        back(page, 'error', `“${entry.displayName}” can’t buy back: only Week 1 losers, before the Week 2 cut-off.`)
    }

    const amountCents = amountOrDefault(formData, rows.competition.buybackFeeCents)
    if (amountCents === null) {
        back(page, 'error', 'Enter the amount they paid in euro, for example 5.')
    }

    await db.transaction(async (tx) => {
        await tx.insert(payments).values({
            entryId,
            kind: 'buyback',
            method,
            status: 'paid',
            amountCents,
            note: text(formData, 'note') || null,
        })
        await tx.update(entries).set({ boughtBack: true }).where(eq(entries.id, entryId))
        await recordAudit(tx, {
            actorEmail: admin.email,
            action: 'entry.recordBuyback',
            targetType: 'entry',
            targetId: entryId,
            after: { method, amountCents },
            reason: text(formData, 'note') || `Buy-back paid by ${method}`,
        })
    })

    await flagOwnEntry(db, admin.email, entry, 'recorded a buy-back for themselves')
    await notifyAdminsOfSignUp(
        { db, mailer: mailerFromEnv(), siteUrl: siteUrl(), adminEmails: process.env['ADMIN_EMAILS'] },
        { entryId, method, amountCents, isBuyback: true },
    )

    back(page, 'notice', `“${entry.displayName}” is back in for Week 2.`)
}

/**
 * A deletion request (Decision 17). The email is removed and every entry
 * becomes “Removed player”, so the history still adds up. The email is not
 * copied into the audit log, which would undo the deletion.
 */
export async function removePersonAction(entryId: string, formData: FormData) {
    const admin = await requireAdmin()
    const entry = await entryOrBack(entryId)
    const page = `/admin/c/${entry.competitionId}/entries`
    const reason = requiredReason(formData.get('reason'))
    if (reason === null || text(formData, 'confirm') !== 'REMOVE') {
        back(page, 'error', 'Type REMOVE and give a reason to delete this person’s details.')
    }

    const db = getDatabase()
    await db.transaction(async (tx) => {
        const theirEntries = await removePersonFromGame(tx, entry.personId, new Date())
        await recordAudit(tx, {
            actorEmail: admin.email,
            action: 'person.remove',
            targetType: 'person',
            targetId: entry.personId,
            before: {
                clickedEntryId: entryId,
                entries: await describeEntries(tx, theirEntries),
            },
            after: { displayName: 'Removed player', email: 'removed' },
            reason,
        })
    })

    back(page, 'notice', 'Their details are removed, and they are out of the game. Their payments stay in the accounts.')
}

/** Who and where each entry is, for the audit log. It never holds an email. */
async function describeEntries(db: Executor, rows: readonly (typeof entries.$inferSelect)[]) {
    const names = await db
        .select({ id: competitions.id, name: competitions.name })
        .from(competitions)
        .where(inArray(competitions.id, [...new Set(rows.map((row) => {
            return row.competitionId
        }))]))
    const nameOf = new Map(names.map((row) => {
        return [row.id, row.name] as const
    }))

    return rows.map((row) => {
        return {
            entryId: row.id,
            displayName: row.displayName,
            status: row.status,
            competitionId: row.competitionId,
            competition: nameOf.get(row.competitionId) ?? null,
        }
    })
}

// ── Weeks ────────────────────────────────────────────────────────────────

/** A fixture override (Decision 9). The feed never undoes it. */
export async function overrideFixtureAction(fixtureId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(fixtureId)
    const db = getDatabase()
    const [fixture] = await db
        .select({ fixture: fixtures, weekNumber: weeks.number })
        .from(fixtures)
        .innerJoin(weeks, eq(weeks.id, fixtures.weekId))
        .where(eq(fixtures.id, fixtureId))
    if (fixture === undefined) {
        back('/admin', 'error', 'No such fixture.')
    }

    const page = `/admin/c/${fixture.fixture.competitionId}/weeks/${fixture.weekNumber}`
    const input = parseFixtureOverride(text(formData, 'result'))
    const reason = requiredReason(formData.get('reason'))
    if (input === null || reason === null) {
        back(page, 'error', 'Enter a score like 2-1, or void, or clear, and a reason.')
    }

    const columns = input.kind === 'clear'
        ? { overrideKind: null, overrideHomeGoals: null, overrideAwayGoals: null, overrideReason: null }
        : input.override.kind === 'void'
            ? { overrideKind: 'void' as const, overrideHomeGoals: null, overrideAwayGoals: null, overrideReason: reason }
            : {
                overrideKind: 'result' as const,
                overrideHomeGoals: input.override.home,
                overrideAwayGoals: input.override.away,
                overrideReason: reason,
            }

    await db.transaction(async (tx) => {
        await tx.update(fixtures).set({ ...columns, updatedAt: new Date() }).where(eq(fixtures.id, fixtureId))
        if (input.kind === 'set') {
            await tx.update(alerts)
                .set({ resolvedAt: new Date() })
                .where(and(eq(alerts.fixtureId, fixtureId), isNull(alerts.resolvedAt)))
        }

        await recordAudit(tx, {
            actorEmail: admin.email,
            action: input.kind === 'clear' ? 'fixture.clearOverride' : 'fixture.override',
            targetType: 'fixture',
            targetId: fixtureId,
            before: {
                overrideKind: fixture.fixture.overrideKind,
                overrideHomeGoals: fixture.fixture.overrideHomeGoals,
                overrideAwayGoals: fixture.fixture.overrideAwayGoals,
            },
            after: columns,
            reason,
        })
    })

    back(page, 'notice', input.kind === 'clear' ? 'Override cleared. The feed result applies again.' : 'Result set. Standings are updated.')
}

/** A pick override (Decision 9): one player, one week, through or out. */
export async function overridePickAction(entryId: string, weekId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(weekId)
    const entry = await entryOrBack(entryId)
    const db = getDatabase()
    const [week] = await db.select().from(weeks).where(eq(weeks.id, weekId))
    if (week === undefined || week.competitionId !== entry.competitionId) {
        back('/admin', 'error', 'No such week for this entry.')
    }

    const page = `/admin/c/${entry.competitionId}/weeks/${week.number}`
    const outcome = text(formData, 'outcome')
    const reason = requiredReason(formData.get('reason'))
    if ((outcome !== 'through' && outcome !== 'out' && outcome !== 'clear') || reason === null) {
        back(page, 'error', 'Choose through, out or clear, and give a reason.')
    }

    const isThisPick = and(eq(pickOverrides.entryId, entryId), eq(pickOverrides.weekId, weekId))
    const [before] = await db.select().from(pickOverrides).where(isThisPick)
    await db.transaction(async (tx) => {
        if (outcome === 'clear') {
            await tx.delete(pickOverrides).where(isThisPick)
        } else {
            await tx.insert(pickOverrides)
                .values({ entryId, weekId, outcome, reason, actorEmail: admin.email })
                .onConflictDoUpdate({
                    target: [pickOverrides.entryId, pickOverrides.weekId],
                    set: { outcome, reason, actorEmail: admin.email, createdAt: new Date() },
                })
        }

        await recordAudit(tx, {
            actorEmail: admin.email,
            action: outcome === 'clear' ? 'pick.clearOverride' : 'pick.override',
            targetType: 'entry',
            targetId: entryId,
            before: before === undefined ? null : { week: week.number, outcome: before.outcome },
            after: outcome === 'clear' ? null : { week: week.number, outcome },
            reason,
        })
    })

    await flagOwnEntry(db, admin.email, entry, outcome === 'clear'
        ? `cleared their override for Week ${week.number}`
        : `set their own result to ${outcome} for Week ${week.number}`)

    back(page, 'notice', outcome === 'clear'
        ? `“${entry.displayName}” follows their result again in Week ${week.number}.`
        : `“${entry.displayName}” is ${outcome} for Week ${week.number}.`)
}

/**
 * Enters a player’s team for a week, for someone who joined late or sent their pick some
 * other way. Works after the cut-off and after the game. Only a team in that week’s games
 * that they have not used can be chosen (src/admin/picks.ts).
 */
export async function setPickAction(entryId: string, weekId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(weekId)
    const entry = await entryOrBack(entryId)
    const db = getDatabase()
    const [week] = await db.select().from(weeks).where(eq(weeks.id, weekId))
    if (week === undefined || week.competitionId !== entry.competitionId) {
        back('/admin', 'error', 'No such week for this entry.')
    }

    const page = `/admin/c/${entry.competitionId}/weeks/${week.number}`
    const teamId = text(formData, 'teamId')
    const reason = requiredReason(formData.get('reason'))
    if (!isUuid(teamId) || reason === null) {
        back(page, 'error', 'Choose a team, and give a reason.')
    }

    // A demo runs on its own clock. Everything else is on the real one.
    const [competition] = await db.select().from(competitions).where(eq(competitions.id, entry.competitionId))
    const now = competition === undefined ? new Date() : competitionNow(competition, new Date())
    const result = await setPickForEntry(db, { entryId, weekId, teamId, now })
    if (result.kind !== 'set') {
        back(page, 'error', setPickProblem(result.kind, entry.displayName))
    }

    await recordAudit(db, {
        actorEmail: admin.email,
        action: 'pick.set',
        targetType: 'entry',
        targetId: entryId,
        before: result.before === null ? null : { week: result.weekNumber, team: result.before },
        after: { week: result.weekNumber, team: result.after },
        reason,
    })
    await flagOwnEntry(db, admin.email, entry, `set their own team to ${result.after} for Week ${result.weekNumber}`)

    back(page, 'notice', `“${entry.displayName}” has ${result.after} for Week ${result.weekNumber}. Their result is updated.`)
}

function setPickProblem(kind: Exclude<SetPickResult['kind'], 'set'>, name: string): string {
    switch (kind) {
        case 'noEntry':
        case 'noWeek':
            return 'That player or week no longer exists. Reload the page and try again.'
        case 'notActive':
            return `“${name}” hasn’t paid, so they can’t have a pick. Record their payment first.`
        case 'notAllowed':
            return `“${name}” can’t have that team this week. They may have used it, or it doesn’t play. Reload and choose again.`
    }
}

/** Moves a week’s fixed cut-off (Decision 12). The time is entered as Irish time. */
export async function overrideCutoffAction(weekId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(weekId)
    const db = getDatabase()
    const [week] = await db.select().from(weeks).where(eq(weeks.id, weekId))
    if (week === undefined) {
        back('/admin', 'error', 'No such week.')
    }

    const page = `/admin/c/${week.competitionId}/weeks/${week.number}`
    const cutoffAt = parseDublinDateTime(text(formData, 'cutoff'))
    const reason = requiredReason(formData.get('reason'))
    if (cutoffAt === null || reason === null) {
        back(page, 'error', 'Choose a date and time, and give a reason.')
    }

    // A demo runs on its own clock. Everything else is on the real one.
    const [competition] = await db.select().from(competitions).where(eq(competitions.id, week.competitionId))
    const now = competition === undefined ? new Date() : competitionNow(competition, new Date())
    const move = checkCutoffMove(week.cutoffAt, cutoffAt, now)
    if (!move.ok) {
        back(page, 'error', move.message)
    }

    await db.transaction(async (tx) => {
        await tx.update(weeks)
            .set({ cutoffAt, cutoffOverridden: true, openedAt: week.openedAt ?? new Date() })
            .where(eq(weeks.id, weekId))
        await recordAudit(tx, {
            actorEmail: admin.email,
            action: 'week.overrideCutoff',
            targetType: 'week',
            targetId: weekId,
            before: { cutoffAt: week.cutoffAt?.toISOString() ?? null },
            after: { cutoffAt: cutoffAt.toISOString() },
            reason,
        })
    })

    back(page, 'notice', 'Cut-off moved.')
}

// ── Alerts ───────────────────────────────────────────────────────────────

export async function resolveAlertAction(alertId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(alertId)
    const db = getDatabase()
    await db.transaction(async (tx) => {
        await tx.update(alerts)
            .set({ resolvedAt: new Date() })
            .where(and(eq(alerts.id, alertId), isNull(alerts.resolvedAt)))
        await recordAudit(tx, {
            actorEmail: admin.email,
            action: 'alert.resolve',
            targetType: 'alert',
            targetId: alertId,
            reason: requiredReason(formData.get('note')) ?? 'Resolved',
        })
    })

    back('/admin/alerts', 'notice', 'Alert resolved.')
}

// ── Helpers ──────────────────────────────────────────────────────────────

/** Emails the player a sign-in link that opens the pick screen. Returns `false` if it could not be sent. */
async function sendAddedEntryEmail(
    personId: string,
    email: string,
    competitionName: string,
    displayName: string,
): Promise<boolean> {
    try {
        const now = new Date()
        const token = await createLink(getDatabase(), personId, 'signin', new Date(now.getTime() + ADDED_LINK_TTL_MS), now)
        const link = new URL('/auth/verify', siteUrl())
        link.searchParams.set('token', token)
        link.searchParams.set('next', '/pick')
        await mailerFromEnv().send({ to: email, ...addedEntryEmail(link.toString(), competitionName, displayName) })
    } catch (error) {
        console.warn('Could not email the added player:', error)
        return false
    }

    return true
}

/**
 * An admin who also plays may change their own entry, but every admin is told, so nobody
 * judges their own game unseen. The alert goes out with the next tick's alert email.
 */
async function flagOwnEntry(db: Database, adminEmail: string, entry: typeof entries.$inferSelect, what: string) {
    const [person] = await db.select({ email: people.email }).from(people).where(eq(people.id, entry.personId))
    if (person === undefined || !isOwnEntry(adminEmail, person.email)) {
        return
    }

    await db.insert(alerts).values({
        competitionId: entry.competitionId,
        kind: 'adminOwnEntry',
        key: `adminOwnEntry:${entry.id}:${Date.now()}`,
        message: `An admin ${what}, on their own entry “${entry.displayName}”. Check that it is right.`,
    }).onConflictDoNothing()
}

function back(path: string, kind: 'notice' | 'error', message: string): never {
    revalidatePath('/admin', 'layout')
    const separator = path.includes('?') ? '&' : '?'
    redirect(`${path}${separator}${kind}=${encodeURIComponent(message)}`)
}

function text(formData: FormData, name: string): string {
    const value = formData.get(name)
    return typeof value === 'string' ? value.trim() : ''
}

/** Ids come from the page. A bad one goes back to the start, never to the database. */
function requireId(id: string) {
    if (!isUuid(id)) {
        back('/admin', 'error', 'That link is not valid.')
    }
}

/** The amount typed in, or the usual fee if the box was left empty. */
function amountOrDefault(formData: FormData, defaultCents: number): number | null {
    const typed = text(formData, 'amount')
    return typed === '' ? defaultCents : parseEuro(typed)
}

function manualMethod(formData: FormData): ManualMethod | null {
    const value = text(formData, 'method')
    return MANUAL_METHODS.find((method) => {
        return method === value
    }) ?? null
}

async function entryOrBack(entryId: string) {
    requireId(entryId)
    const [entry] = await getDatabase().select().from(entries).where(eq(entries.id, entryId))
    if (entry === undefined) {
        back('/admin', 'error', 'No such entry.')
    }

    return entry
}

function pickFields<T extends object, K extends keyof T>(source: T, keys: readonly K[]): Pick<T, K> {
    const result = {} as Pick<T, K>
    for (const key of keys) {
        result[key] = source[key]
    }

    return result
}

/**
 * Deletes the entries the admin ticked on the Delete test players page, with their
 * payments, and any person left with nothing. DELETE must be typed. Live Stripe
 * payments always stop it, and cash or Revolut ones need the box ticked.
 */
export async function deleteChosenEntriesAction(competitionId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(competitionId)
    const page = `/admin/c/${competitionId}/cleanup`
    const entryIds = formData.getAll('entryId').filter((value): value is string => {
        return typeof value === 'string' && isUuid(value)
    })
    if (entryIds.length === 0) {
        back(page, 'error', 'Tick the players you want to delete.')
    }

    if (text(formData, 'confirm') !== 'DELETE') {
        back(page, 'error', 'Type DELETE to confirm.')
    }

    const result = await deleteEntries(getDatabase(), {
        entryIds,
        keepEmails: [...parseAdminEmails(process.env['ADMIN_EMAILS'])],
        manualPaymentsAreTests: formData.get('manualAreTests') === 'on',
        actorEmail: admin.email,
        reason: requiredReason(formData.get('reason')) ?? 'Deleted test players',
    })
    switch (result.kind) {
        case 'nothingChosen':
            back(page, 'error', 'Those players are already gone.')
        case 'liveMoney':
            back(page, 'error', `Not deleted: ${result.names.join(', ')} paid with a live card payment. Withdraw and refund them instead.`)
        case 'manualMoney':
            back(page, 'error', `Not deleted: ${result.names.join(', ')} paid by cash or Revolut. Tick the box to say those were only tests, then try again.`)
        case 'deleted':
            back(page, 'notice', `Deleted ${result.entries} ${result.entries === 1 ? 'player' : 'players'}.`)
    }
}

/**
 * Refunds a second Stripe payment for the same thing, for example a player charged twice
 * for one entry. The entry stays paid by the other payment.
 */
export async function refundExtraPaymentAction(paymentId: string, formData: FormData) {
    const admin = await requireAdmin()
    requireId(paymentId)
    const db = getDatabase()
    const [row] = await db
        .select({ competitionId: entries.competitionId, displayName: entries.displayName })
        .from(payments)
        .innerJoin(entries, eq(entries.id, payments.entryId))
        .where(eq(payments.id, paymentId))
    if (row === undefined) {
        back('/admin', 'error', 'No such payment.')
    }

    const page = `/admin/c/${row.competitionId}/entries`
    const reason = requiredReason(formData.get('reason')) ?? 'Charged twice'
    // back() works by throwing, so it must stay outside the try.
    let result: RefundExtraResult | null = null
    try {
        result = await refundExtraPayment(db, gatewayFromEnv(), paymentId, admin.email, reason, new Date())
    } catch (error) {
        console.error(`Could not refund payment ${paymentId}:`, error)
    }

    if (result === null) {
        back(page, 'error', 'Stripe didn’t take the refund, so nothing changed. Try again in a minute.')
    }

    switch (result.kind) {
        case 'refunded':
            back(page, 'notice', `Refunded ${formatEuro(result.amountCents)} to “${row.displayName}”. Their entry stays paid.`)
        case 'onlyPayment':
            back(page, 'error', `That is “${row.displayName}”’s only payment, so it isn’t extra. Nothing was refunded.`)
        case 'notPaid':
            back(page, 'error', 'That payment has already been refunded.')
        case 'notStripe':
            back(page, 'error', 'Only card payments can be refunded here. Hand cash or Revolut back yourself.')
        case 'noPayment':
            back(page, 'error', 'No such payment.')
    }
}
