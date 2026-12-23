// Created by Claude driven by Eddie Long on 2026-10-31.
//
// Runs one tick for every active competition (PLAN.md section 6):
//   1. sync the feeds and save fixture changes and alerts
//   2. open the next week, lock and auto-assign, mark weeks settled,
//      and move the competition status on (planTick)
//
// Each competition is handled in one transaction holding a Postgres
// advisory lock, so two ticks at once (the scheduler and a page request)
// can never assign picks twice. Every step can be repeated safely.

import { and, eq, inArray, sql } from 'drizzle-orm'

import type { Database } from '@/db/client'
import { fromFixtureState, toGameState } from '@/db/game-state'
import { activeCompetitionIds, finishedCompetitionIds, loadCompetitionRows } from '@/db/load'
import type { Executor } from '@/db/load'
import { alerts, competitions, fixtures, picks, weeks } from '@/db/schema'
import type { FixtureChange } from '@/feeds/sync'
import { auditSchedule, isScheduleCheckDue, scheduleCountAlerts } from '@/feeds/schedule-audit'
import { syncFixtures } from '@/feeds/sync'
import { competitionNow } from '@/demo/clock'
import type { FeedStanding } from '@/feeds/football-data'
import type { FeedMatch } from '@/feeds/types'

import { expireHolds } from '@/payments/service'

import { syncAlertRow, tickAlertRow } from './alert-messages'
import type { AlertNames, AlertRow } from './alert-messages'
import { planTick } from './plan-tick'
import type { CompetitionStatus } from './plan-tick'
import { saveTeamStandings, teamStandingRows } from './team-standings'

/** Where the tick gets the feeds. `null` skips the sync (used on page requests). */
export interface FeedSource {
    primary(season: number): Promise<readonly FeedMatch[]>
    secondary(teamNames: readonly string[]): Promise<readonly FeedMatch[]>
    /** The league table, for the pick screen. Optional: without it, the table is left as it was. */
    standings?(season: number): Promise<readonly FeedStanding[]>
}

export interface TickReport {
    readonly competitionId: string
    /**
     * `partial`: the main feed worked and the FPL cross-check did not. Postponements and
     * kick-off changes were still applied. Results wait for FPL, so none are saved yet.
     */
    readonly feed: 'synced' | 'skipped' | { readonly error: string } | { readonly partial: string }
    readonly fixtureChanges: number
    readonly openedWeeks: readonly number[]
    readonly autoPicks: number
    readonly settledWeeks: readonly number[]
    readonly status: CompetitionStatus
    readonly newAlerts: number
}

export interface TickFailure {
    readonly competitionId: string
    readonly message: string
}

/**
 * Ticks every active competition. One that throws is reported and skipped, so a
 * broken competition (a demo, say) can never stop the real one from locking.
 */
export async function runTickSafely(
    db: Database,
    now: Date,
    feeds: FeedSource | null,
): Promise<{ readonly reports: readonly TickReport[]; readonly failures: readonly TickFailure[] }> {
    const reports: TickReport[] = []
    const failures: TickFailure[] = []
    for (const competitionId of await activeCompetitionIds(db)) {
        try {
            reports.push(await tickCompetition(db, competitionId, now, feeds))
        } catch (error) {
            console.error(`Tick failed for competition ${competitionId}:`, error)
            failures.push({ competitionId, message: error instanceof Error ? error.message : String(error) })
        }
    }

    // A finished competition runs again if a correction takes its winner away. No feed call for these:
    // they only need the rules applied to what we hold.
    for (const competitionId of await finishedCompetitionIds(db)) {
        try {
            reports.push(await tickCompetition(db, competitionId, now, null))
        } catch (error) {
            console.error(`Tick failed for finished competition ${competitionId}:`, error)
            failures.push({ competitionId, message: error instanceof Error ? error.message : String(error) })
        }
    }

    return { reports, failures }
}

/** Like `runTickSafely`, but throws if any competition failed, after trying them all. */
export async function runTick(db: Database, now: Date, feeds: FeedSource | null): Promise<readonly TickReport[]> {
    const { reports, failures } = await runTickSafely(db, now, feeds)
    const first = failures[0]
    if (first !== undefined) {
        throw new Error(`Tick failed for ${failures.length} competition(s). First: ${first.message}`)
    }

    return reports
}

/** The lock-and-assign part only. Cheap enough to run on page requests. */
export async function ensureLocked(db: Database, competitionId: string, now: Date): Promise<TickReport> {
    return tickCompetition(db, competitionId, now, null)
}

async function tickCompetition(
    db: Database,
    competitionId: string,
    now: Date,
    feeds: FeedSource | null,
): Promise<TickReport> {
    const fetched = await fetchFeeds(db, competitionId, feeds)

    return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${competitionId}))`)
        await expireHolds(tx, now, competitionId)

        let rows = await loadCompetitionRows(tx, competitionId)
        // A demo runs on its own clock (src/demo/clock.ts).
        const clock = competitionNow(rows.competition, now)
        const names = alertNamesOf(rows)
        let fixtureChanges = 0
        let newAlerts = 0

        if (fetched.kind === 'fetched') {
            const teamNames = new Map(rows.teams.map((team) => {
                return [team.id, team.fullName] as const
            }))
            const state = toGameState(rows)
            const externalIds = new Map(rows.fixtures.map((row) => {
                return [row.id, row.externalId] as const
            }))
            const result = syncFixtures({
                fixtures: state.fixtures.map((fixture) => {
                    return { ...fixture, externalId: externalIds.get(fixture.id) ?? 0 }
                }),
                weeks: state.weeks,
                teamNames,
                primary: fetched.primary,
                secondary: fetched.secondary,
                now: clock,
            })

            await applyFixtureChanges(tx, result.changes, clock)
            newAlerts += await insertAlerts(tx, competitionId, result.alerts.map((alert) => {
                return syncAlertRow(alert, names)
            }))
            fixtureChanges = result.changes.length

            if (fixtureChanges > 0) {
                rows = await loadCompetitionRows(tx, competitionId)
            }

            if (fetched.standings !== null) {
                await saveTeamStandings(tx, teamStandingRows(rows.teams, fetched.primary, fetched.standings, now))
            }

            // Now and then, check the whole list against the season (see schedule-audit.ts).
            if (isScheduleCheckDue(now)) {
                const audit = auditSchedule({
                    fixtures: rows.fixtures.map((row) => {
                        return {
                            externalId: row.externalId,
                            weekNumber: weekNumberOf(rows, row.weekId),
                            homeTeamId: row.homeTeamId,
                            awayTeamId: row.awayTeamId,
                        }
                    }),
                    weeks: rows.weeks.map((week) => {
                        return { number: week.number, plMatchday: week.plMatchday, isSettled: week.settledAt !== null }
                    }),
                    teams: rows.teams,
                    feed: fetched.primary,
                })
                newAlerts += await insertAlerts(tx, competitionId, audit.map((alert) => {
                    return { kind: alert.kind, key: alert.key, fixtureId: null, message: alert.message }
                }))
            }
        }

        const plan = planTick({
            state: toGameState(rows),
            weeks: rows.weeks,
            status: rows.competition.status,
            now: clock,
        })

        const weekIdByNumber = new Map(rows.weeks.map((week) => {
            return [week.number, week.id] as const
        }))
        const weekIdOf = (number: number): string => {
            const id = weekIdByNumber.get(number)
            if (id === undefined) {
                throw new Error(`No week ${number} in competition ${competitionId}`)
            }

            return id
        }

        for (const opening of plan.openings) {
            await tx.update(weeks)
                .set({ cutoffAt: opening.cutoffAt, openedAt: clock })
                .where(and(eq(weeks.id, weekIdOf(opening.weekNumber)), sql`${weeks.openedAt} is null`))
        }

        // The moment a week opens, check every team plays once. Do not wait for the periodic check,
        // which can be up to 6 hours away and needs a feed. The week still opens: the admin decides.
        if (plan.openings.length > 0) {
            const opened = new Set(plan.openings.map((opening) => {
                return opening.weekNumber
            }))
            const openedAlerts = scheduleCountAlerts({
                fixtures: rows.fixtures.map((row) => {
                    return {
                        externalId: row.externalId,
                        weekNumber: weekNumberOf(rows, row.weekId),
                        homeTeamId: row.homeTeamId,
                        awayTeamId: row.awayTeamId,
                    }
                }),
                weeks: rows.weeks.filter((week) => {
                    return opened.has(week.number)
                }).map((week) => {
                    return { number: week.number, plMatchday: week.plMatchday, isSettled: false }
                }),
                teams: rows.teams,
            })
            newAlerts += await insertAlerts(tx, competitionId, openedAlerts.map((alert) => {
                return { kind: alert.kind, key: alert.key, fixtureId: null, message: alert.message }
            }))
        }

        if (plan.picks.length > 0) {
            await tx.insert(picks)
                .values(plan.picks.map((pick) => {
                    return {
                        entryId: pick.entryId,
                        weekId: weekIdOf(pick.week),
                        teamId: pick.teamId,
                        source: pick.source,
                        updatedAt: clock,
                    }
                }))
                .onConflictDoUpdate({
                    target: [picks.entryId, picks.weekId],
                    set: { teamId: sql`excluded.team_id`, source: sql`excluded.source`, updatedAt: clock },
                })
        }

        if (plan.settledWeeks.length > 0) {
            await tx.update(weeks)
                .set({ settledAt: clock })
                .where(and(inArray(weeks.id, plan.settledWeeks.map(weekIdOf)), sql`${weeks.settledAt} is null`))
        }

        if (plan.status !== rows.competition.status) {
            await tx.update(competitions).set({ status: plan.status }).where(eq(competitions.id, competitionId))
        }

        newAlerts += await insertAlerts(tx, competitionId, plan.alerts.map((alert) => {
            return tickAlertRow(alert, names)
        }))

        return {
            competitionId,
            feed: feedReportOf(fetched),
            fixtureChanges,
            openedWeeks: plan.openings.map((opening) => {
                return opening.weekNumber
            }),
            autoPicks: plan.picks.length,
            settledWeeks: plan.settledWeeks,
            status: plan.status,
            newAlerts,
        }
    })
}

type Fetched =
    | {
        readonly kind: 'fetched'
        readonly primary: readonly FeedMatch[]
        readonly secondary: readonly FeedMatch[]
        /** Why the cross-check feed is missing, or `null` if it worked. */
        readonly secondaryError: string | null
        /** The league table, or `null` if there is none this time. The saved one stays. */
        readonly standings: readonly FeedStanding[] | null
    }
    | { readonly kind: 'skipped' }
    | { readonly kind: 'failed'; readonly error: string }

function feedReportOf(fetched: Fetched): TickReport['feed'] {
    switch (fetched.kind) {
        case 'skipped':
            return 'skipped'
        case 'failed':
            return { error: fetched.error }
        case 'fetched':
            return fetched.secondaryError === null ? 'synced' : { partial: fetched.secondaryError }
    }
}

function messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error)
}

/** Network calls happen outside the transaction. A feed failure never blocks locking. */
async function fetchFeeds(db: Database, competitionId: string, feeds: FeedSource | null): Promise<Fetched> {
    if (feeds === null) {
        return { kind: 'skipped' }
    }

    try {
        const rows = await loadCompetitionRows(db, competitionId)
        if (rows.competition.isDemo) {
            return { kind: 'skipped' }
        }

        const teamNames = rows.teams.map((team) => {
            return team.fullName
        })
        // Each feed on its own: if the cross-check is down, the main feed still counts for
        // postponements and kick-off changes. Results need both, so they wait. The league
        // table is only for show, so if it fails the last one stays.
        const [primary, secondary, standings] = await Promise.allSettled([
            feeds.primary(rows.competition.season),
            feeds.secondary(teamNames),
            feeds.standings === undefined ? Promise.resolve(null) : feeds.standings(rows.competition.season),
        ])
        if (primary.status === 'rejected') {
            return { kind: 'failed', error: messageOf(primary.reason) }
        }

        if (standings.status === 'rejected') {
            console.warn('Could not fetch the league table:', messageOf(standings.reason))
        }

        return {
            kind: 'fetched',
            primary: primary.value,
            secondary: secondary.status === 'fulfilled' ? secondary.value : [],
            secondaryError: secondary.status === 'rejected' ? `The FPL cross-check failed: ${messageOf(secondary.reason)}` : null,
            standings: standings.status === 'fulfilled' ? standings.value : null,
        }
    } catch (error) {
        return { kind: 'failed', error: messageOf(error) }
    }
}

async function applyFixtureChanges(tx: Executor, changes: readonly FixtureChange[], now: Date) {
    for (const change of changes) {
        const columns = change.kind === 'kickoff'
            ? { kickoffAt: change.kickoffAt }
            : fromFixtureState(change.state)

        await tx.update(fixtures)
            .set({ ...columns, updatedAt: now })
            .where(and(eq(fixtures.id, change.fixtureId), sql`${fixtures.overrideKind} is null`))
    }
}

/** Inserts alerts that are not already open. Returns how many are new. */
async function insertAlerts(tx: Executor, competitionId: string, rows: readonly AlertRow[]): Promise<number> {
    if (rows.length === 0) {
        return 0
    }

    const inserted = await tx.insert(alerts)
        .values(rows.map((row) => {
            return { competitionId, kind: row.kind, key: row.key, fixtureId: row.fixtureId, message: row.message }
        }))
        .onConflictDoNothing()
        .returning({ id: alerts.id })

    return inserted.length
}

function weekNumberOf(rows: Awaited<ReturnType<typeof loadCompetitionRows>>, weekId: string): number {
    return rows.weeks.find((week) => {
        return week.id === weekId
    })?.number ?? 0
}

function alertNamesOf(rows: Awaited<ReturnType<typeof loadCompetitionRows>>): AlertNames {
    const teamName = new Map(rows.teams.map((team) => {
        return [team.id, team.fullName] as const
    }))
    const fixtureLabels = new Map(rows.fixtures.map((fixture) => {
        const home = teamName.get(fixture.homeTeamId) ?? 'Unknown'
        const away = teamName.get(fixture.awayTeamId) ?? 'Unknown'
        return [fixture.id, `${home} v ${away}`] as const
    }))
    const entryNames = new Map(rows.entries.map((entry) => {
        return [entry.id, entry.displayName] as const
    }))

    return {
        fixtureLabel: (fixtureId) => {
            return fixtureLabels.get(fixtureId) ?? 'A fixture'
        },
        entryName: (entryId) => {
            return entryNames.get(entryId) ?? 'A player'
        },
    }
}
