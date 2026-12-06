// Created by Claude driven by Eddie Long on 2026-11-04.
//
// Who has their email removed (Decision 17, PLAN.md section 6 step 8).
// Pure, so it is tested.
//
// A person's email goes 90 days after the last of their competitions ends.
// Admins are kept.
// A competition ends when it is finished. The end time is when its last
// week settled.
// Someone with no entry at all, for example after their competition was
// deleted, has nothing to keep their email for. It goes after 7 days.

const DAY_MS = 24 * 60 * 60 * 1000

export const RETENTION_DAYS = 90
/** How long an address with no entries is kept. A person who has just entered is never without one. */
export const ORPHAN_DAYS = 7

export interface RetentionPerson {
    readonly isAdmin: boolean
    /** One per competition they entered. `null` while it hasn't ended. */
    readonly competitionEnds: readonly (Date | null)[]
    /** When the person was added, if they have no entry in any competition at all. Otherwise left out. */
    readonly orphanedSince?: Date | undefined
}

export function isDueForRemoval(person: RetentionPerson, now: Date): boolean {
    if (person.isAdmin) {
        return false
    }

    if (person.orphanedSince !== undefined) {
        return now.getTime() - person.orphanedSince.getTime() >= ORPHAN_DAYS * DAY_MS
    }

    if (person.competitionEnds.length === 0) {
        return false
    }

    return person.competitionEnds.every((end) => {
        return end !== null && now.getTime() - end.getTime() >= RETENTION_DAYS * DAY_MS
    })
}
