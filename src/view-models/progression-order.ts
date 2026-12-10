// Created by Claude driven by Eddie Long on 2026-12-10.
//
// Puts the signed-in player where they look first. Pure, with only type imports,
// so the grid in the browser does not pull the rules engine with it.

import type { ProgressionSection } from './progression'

/** Is this entry in the “still in” section? `false` for a signed-out visitor. */
export function isEntryStillIn(sections: readonly ProgressionSection[], entryId: string | undefined): boolean {
    if (entryId === undefined) {
        return false
    }

    return sections.some((section) => {
        return section.isStillIn && section.rows.some((row) => {
            return row.entryId === entryId
        })
    })
}

/**
 * The same sections, with the signed-in player first in the “still in” section if they are
 * there. Everyone else keeps their order. A player who is out stays where they are.
 */
export function withEntryFirst(
    sections: readonly ProgressionSection[],
    entryId: string | undefined,
): readonly ProgressionSection[] {
    if (entryId === undefined) {
        return sections
    }

    return sections.map((section) => {
        const mine = section.isStillIn
            ? section.rows.find((row) => {
                return row.entryId === entryId
            })
            : undefined
        if (mine === undefined) {
            return section
        }

        return {
            ...section,
            rows: [mine, ...section.rows.filter((row) => {
                return row.entryId !== entryId
            })],
        }
    })
}
