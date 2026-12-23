// Created by Claude driven by Eddie Long on 2026-12-10.

import { describe, expect, it } from 'vitest'

import type { ProgressionRow, ProgressionSection } from '../progression'
import { isEntryStillIn, withEntryFirst } from '../progression-order'

function row(entryId: string): ProgressionRow {
    return { entryId, name: entryId, weekTeamName: null, isWinner: false, isProvisionallyOut: false, cells: [] }
}

const sections: ProgressionSection[] = [
    { key: 'in', title: 'Still in', isStillIn: true, rows: [row('ann'), row('bob'), row('cat')] },
    { key: 'out-1', title: 'Out in Week 1', isStillIn: false, rows: [row('dan'), row('eve')] },
]

const order = (result: readonly ProgressionSection[]) => {
    return result.map((section) => {
        return section.rows.map((entry) => {
            return entry.entryId
        })
    })
}

describe('isEntryStillIn', () => {
    it('is true only for a player in the “still in” section', () => {
        expect(isEntryStillIn(sections, 'bob')).toBe(true)
        expect(isEntryStillIn(sections, 'dan')).toBe(false)
        expect(isEntryStillIn(sections, undefined)).toBe(false)
        expect(isEntryStillIn(sections, 'nobody')).toBe(false)
    })
})

describe('withEntryFirst', () => {
    it('puts a player who is still in at the top, and keeps everyone else in order', () => {
        expect(order(withEntryFirst(sections, 'cat'))).toEqual([['cat', 'ann', 'bob'], ['dan', 'eve']])
    })

    it('leaves a player who is out where they are', () => {
        expect(order(withEntryFirst(sections, 'eve'))).toEqual([['ann', 'bob', 'cat'], ['dan', 'eve']])
    })

    it('changes nothing for a visitor who is not signed in', () => {
        expect(order(withEntryFirst(sections, undefined))).toEqual([['ann', 'bob', 'cat'], ['dan', 'eve']])
    })
})
