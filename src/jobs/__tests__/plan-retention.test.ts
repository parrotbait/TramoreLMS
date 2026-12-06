// Created by Claude driven by Eddie Long on 2026-11-04.

import { describe, expect, it } from 'vitest'

import { isDueForRemoval, ORPHAN_DAYS, RETENTION_DAYS } from '../plan-retention'

const DAY_MS = 24 * 60 * 60 * 1000
const now = new Date(Date.UTC(2027, 8, 1))

function daysAgo(days: number): Date {
    return new Date(now.getTime() - days * DAY_MS)
}

const person = { isAdmin: false }

describe('isDueForRemoval', () => {
    it('removes the email 90 days after the competition ends', () => {
        expect(RETENTION_DAYS).toBe(90)
        expect(isDueForRemoval({ ...person, competitionEnds: [daysAgo(90)] }, now)).toBe(true)
        expect(isDueForRemoval({ ...person, competitionEnds: [daysAgo(89)] }, now)).toBe(false)
    })

    it('keeps the email while any of their competitions is still going', () => {
        expect(isDueForRemoval({ ...person, competitionEnds: [daysAgo(400), null] }, now)).toBe(false)
    })

    it('waits for the last of their competitions', () => {
        expect(isDueForRemoval({ ...person, competitionEnds: [daysAgo(400), daysAgo(10)] }, now)).toBe(false)
    })

    it('keeps admins, and people with no entries', () => {
        expect(isDueForRemoval({ ...person, isAdmin: true, competitionEnds: [daysAgo(400)] }, now)).toBe(false)
        expect(isDueForRemoval({ ...person, competitionEnds: [] }, now)).toBe(false)
    })
})

describe('isDueForRemoval: a person with no entry anywhere', () => {
    it('keeps the email for a week, then removes it, as there is nothing left to keep it for', () => {
        expect(ORPHAN_DAYS).toBe(7)
        expect(isDueForRemoval({ ...person, competitionEnds: [], orphanedSince: daysAgo(7) }, now)).toBe(true)
        expect(isDueForRemoval({ ...person, competitionEnds: [], orphanedSince: daysAgo(6) }, now)).toBe(false)
    })

    it('never removes an admin, however long they have had no entry', () => {
        expect(isDueForRemoval({ isAdmin: true, competitionEnds: [], orphanedSince: daysAgo(400) }, now)).toBe(false)
    })
})
