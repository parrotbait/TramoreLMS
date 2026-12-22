// Created by Claude driven by Eddie Long on 2026-12-22.

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ListSkeleton, PickSkeleton } from '../Skeletons'

describe('the loading placeholders', () => {
    for (const [name, element] of [['pick', <PickSkeleton key="p" />], ['list', <ListSkeleton key="l" />]] as const) {
        const html = renderToStaticMarkup(element)

        it(`${name}: tells a screen reader the page is loading, once`, () => {
            expect(html).toContain('role="status"')
            expect(html).toContain('aria-busy="true"')
            expect(html.match(/Loading…/g)).toHaveLength(1)
        })

        it(`${name}: pulses, and stands still when the device asks for less motion`, () => {
            expect(html).toContain('animate-pulse')
            expect(html).toContain('motion-reduce:animate-none')
        })

        it(`${name}: is hidden from screen readers apart from that one message`, () => {
            const blocks = html.match(/<div aria-hidden="true"/g) ?? []
            expect(blocks.length).toBeGreaterThan(3)
        })
    }

    it('the pick one is the shape of the pick screen: a banner, then games with two teams each', () => {
        const html = renderToStaticMarkup(<PickSkeleton />)

        expect(html.match(/data-team/g)).toHaveLength(6)
        expect(html).toContain('data-banner')
    })
})
