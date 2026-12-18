// Created by Claude driven by Eddie Long on 2026-12-18.

import { describe, expect, it } from 'vitest'

import { formatOrdinal } from '../format'

describe('formatOrdinal', () => {
    it('says a league position the way people do', () => {
        expect([1, 2, 3, 4, 10].map(formatOrdinal)).toEqual(['1st', '2nd', '3rd', '4th', '10th'])
    })

    it('uses “th” for 11, 12 and 13, and the usual ending after', () => {
        expect([11, 12, 13, 20, 21, 22, 23].map(formatOrdinal)).toEqual(['11th', '12th', '13th', '20th', '21st', '22nd', '23rd'])
    })
})
