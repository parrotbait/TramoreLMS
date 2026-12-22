// Created by Claude driven by Eddie Long on 2026-12-22.
//
// Development only. A made-up person with three players, so the player switcher can be tried
// without a database. Switching takes a few seconds here on purpose, to see it working.

import type { MyEntry } from '@/entries/gate'

/** How long a switch takes in the demo. A real one takes a fraction of a second. */
export const DEMO_SWITCH_MS = 2500

function entry(entryId: string, displayName: string): MyEntry {
    return {
        entryId,
        competitionId: 'demo',
        competitionName: 'Last Man Standing 2026/27',
        displayName,
        status: 'active',
        holdExpiresAt: null,
        entryFeeCents: 1000,
    }
}

export const DEMO_ENTRIES: readonly MyEntry[] = [
    entry('demo-1', 'Aoife K'),
    entry('demo-2', 'Aoife’s Dad'),
    entry('demo-3', 'Seán Ó Briain (2)'),
]

const globalDemo = globalThis as typeof globalThis & { lmsSwitcherDemo?: string }

export function selectedDemoEntry(): MyEntry {
    return DEMO_ENTRIES.find((candidate) => {
        return candidate.entryId === globalDemo.lmsSwitcherDemo
    }) ?? (DEMO_ENTRIES[0] as MyEntry)
}

export function selectDemoEntry(entryId: string): void {
    if (DEMO_ENTRIES.some((candidate) => {
        return candidate.entryId === entryId
    })) {
        globalDemo.lmsSwitcherDemo = entryId
    }
}
