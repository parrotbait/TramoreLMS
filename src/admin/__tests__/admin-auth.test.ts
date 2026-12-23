// Created by Claude driven by Eddie Long on 2026-12-23.
//
// Every admin page and route checks for an admin itself. The admin layout checks
// too, but Next.js can skip a layout when it renders a page on its own, so the
// layout is not enough. These tests read the source, so a new admin page cannot
// be added without the check.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const ADMIN_ROOT = join('src', 'app', 'admin')
/** The sign-in page is public by design. */
const PUBLIC_PAGES = [join(ADMIN_ROOT, 'signin', 'page.tsx')]

function filesNamed(directory: string, pattern: RegExp): string[] {
    return readdirSync(directory).flatMap((name) => {
        const path = join(directory, name)
        if (statSync(path).isDirectory()) {
            return filesNamed(path, pattern)
        }

        return pattern.test(name) ? [path] : []
    })
}

describe('admin pages and routes check for an admin themselves', () => {
    it('calls requireAdmin in every admin page', () => {
        const pages = filesNamed(ADMIN_ROOT, /^page\.tsx$/).filter((path) => {
            return !PUBLIC_PAGES.includes(path)
        })

        const offenders = pages.filter((path) => {
            return !readFileSync(path, 'utf8').includes('await requireAdmin()')
        })

        expect(pages.length).toBeGreaterThan(5)
        expect(offenders).toEqual([])
    })

    it('calls requireAdmin in every admin route handler', () => {
        const routes = filesNamed(ADMIN_ROOT, /^route\.tsx?$/)

        const offenders = routes.filter((path) => {
            return !readFileSync(path, 'utf8').includes('await requireAdmin()')
        })

        expect(routes.length).toBeGreaterThan(0)
        expect(offenders).toEqual([])
    })

    it('checks inside the loaders that return emails, payments and picks', () => {
        const source = readFileSync(join('src', 'admin', 'load.ts'), 'utf8')

        expect(source.match(/await requireAdmin\(\)/g)?.length).toBe(2)
    })
})
