// Created by Claude driven by Eddie Long on 2026-12-23.

import { describe, expect, it } from 'vitest'

import { liveLineOf } from '../live-line'

describe('liveLineOf: winning', () => {
    it('says so, plainly', () => {
        expect(liveLineOf({ mine: 1, theirs: 0, minute: 30 })).toEqual({ mood: 'winning', text: 'You’re winning.' })
    })

    it('says nearly there late on, whatever the margin', () => {
        expect(liveLineOf({ mine: 2, theirs: 0, minute: 80 })).toEqual({ mood: 'winning', text: 'Winning. Nearly there.' })
        expect(liveLineOf({ mine: 1, theirs: 0, minute: 75 }).text).toBe('Winning. Nearly there.')
        expect(liveLineOf({ mine: 1, theirs: 0, minute: 74 }).text).toBe('You’re winning.')
    })
})

describe('liveLineOf: level', () => {
    it('says what is needed, and never says a draw is out', () => {
        const line = liveLineOf({ mine: 1, theirs: 1, minute: 40 })

        expect(line).toEqual({ mood: 'level', text: 'Level. You need a goal.' })
        expect(line.text).not.toContain('out')
    })

    it('adds “soon” late on', () => {
        expect(liveLineOf({ mine: 0, theirs: 0, minute: 85 }).text).toBe('Level. You need a goal soon.')
        expect(liveLineOf({ mine: 0, theirs: 0, minute: 74 }).text).toBe('Level. You need a goal.')
    })
})

describe('liveLineOf: losing', () => {
    it('is kind early on, when there is plenty of time', () => {
        expect(liveLineOf({ mine: 0, theirs: 1, minute: 15 })).toEqual({ mood: 'losing', text: 'Behind, but plenty of time.' })
        expect(liveLineOf({ mine: 0, theirs: 1, minute: 29 }).text).toBe('Behind, but plenty of time.')
    })

    it('says how many goals are needed to win, which is one more than the gap', () => {
        expect(liveLineOf({ mine: 0, theirs: 1, minute: 62 }).text).toBe('Losing. You need 2 goals.')
        expect(liveLineOf({ mine: 0, theirs: 2, minute: 70 }).text).toBe('Losing. You need 3 goals.')
        expect(liveLineOf({ mine: 1, theirs: 4, minute: 50 }).text).toBe('Losing. You need 4 goals.')
    })

    it('only talks about time when there is little left', () => {
        expect(liveLineOf({ mine: 0, theirs: 1, minute: 88 }).text).toBe('Time’s running out. You need 2 goals.')
        expect(liveLineOf({ mine: 0, theirs: 1, minute: 80 }).text).toBe('Time’s running out. You need 2 goals.')
        expect(liveLineOf({ mine: 0, theirs: 1, minute: 79 }).text).toBe('Losing. You need 2 goals.')
    })
})

describe('liveLineOf: when the minute is not known', () => {
    it('says nothing about time, and still says the goals', () => {
        expect(liveLineOf({ mine: 1, theirs: 0, minute: null }).text).toBe('You’re winning.')
        expect(liveLineOf({ mine: 1, theirs: 1, minute: null }).text).toBe('Level. You need a goal.')
        expect(liveLineOf({ mine: 0, theirs: 1, minute: null }).text).toBe('Losing. You need 2 goals.')
    })
})

describe('liveLineOf: the colour', () => {
    it('is gold only when winning, because a draw is out', () => {
        expect(liveLineOf({ mine: 1, theirs: 0, minute: 10 }).mood).toBe('winning')
        expect(liveLineOf({ mine: 1, theirs: 1, minute: 10 }).mood).toBe('level')
        expect(liveLineOf({ mine: 0, theirs: 1, minute: 10 }).mood).toBe('losing')
    })
})
