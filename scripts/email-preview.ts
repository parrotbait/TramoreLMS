// Created by Claude driven by Eddie Long on 2026-12-08.
//
// Writes every email to .email-preview/ as HTML, with sample details, and
// opens an index page in the browser. No database or server needed.
//
//   pnpm email:preview
//   pnpm email:preview --no-open    write the files only
//
// Links point at http://localhost:3000, so the shield and WhatsApp icons show
// while pnpm dev is running. Without it, only the images are missing.
// Switch macOS to dark mode to see the dark colours.

import { spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

import { escapeHtml } from '@/email/layout'
import type { EmailContent } from '@/email/templates'
import {
    addedEntryEmail,
    alertEmail,
    demoInviteEmail,
    reminderEmail,
    signInEmail,
    signUpEmail,
    welcomeEmail,
} from '@/email/templates'

const { values } = parseArgs({
    options: {
        'no-open': { type: 'boolean', default: false },
    },
})

const SITE = 'http://localhost:3000'
const LINK = `${SITE}/auth/verify?token=preview&next=%2Fpick`
const OUT = resolve('.email-preview')

interface Preview {
    readonly file: string
    readonly label: string
    readonly email: EmailContent
}

const signUp = {
    displayName: 'Aoife K',
    email: 'aoife@example.com',
    competitionName: 'Last Man Standing 2026/27',
    paidBy: 'card',
    amountLabel: '€10.00',
    playerCount: 12,
    entriesUrl: `${SITE}/admin/c/preview/entries`,
}

const PREVIEWS: readonly Preview[] = [
    { file: 'sign-in', label: 'Player sign-in link', email: signInEmail(LINK, 'signin') },
    { file: 'welcome', label: 'You’re in (paid by card)', email: welcomeEmail(LINK, 'Last Man Standing 2026/27') },
    { file: 'added', label: 'You’re in (added by an admin)', email: addedEntryEmail(LINK, 'Last Man Standing 2026/27', 'Aoife K') },
    {
        file: 'reminder',
        label: 'Pick reminder',
        email: reminderEmail(LINK, { weekNumber: 3, plMatchday: 14, cutoffLabel: 'Sat 21 Nov, 11:30', entryNames: ['Aoife K', 'Aoife’s Dad'] }),
    },
    { file: 'demo-welcome', label: 'Demo: you’re in', email: welcomeEmail(LINK, 'the demo', true) },
    { file: 'demo-invite', label: 'Demo: invite', email: demoInviteEmail(LINK, 'Aoife') },
    { file: 'admin-sign-in', label: 'Admin sign-in link', email: signInEmail(LINK, 'admin') },
    {
        file: 'admin-alert',
        label: 'Admin: new alerts',
        email: alertEmail(`${SITE}/admin/alerts`, [
            { competitionName: 'LMS 2026/27', message: 'The two feeds disagree on the score for Arsenal v Chelsea.' },
            { competitionName: 'LMS 2026/27', message: 'Week 4 has no fixtures.' },
        ]),
    },
    { file: 'admin-sign-up', label: 'Admin: new player', email: signUpEmail(signUp) },
    { file: 'admin-buy-back', label: 'Admin: buy-back', email: signUpEmail({ ...signUp, isBuyback: true }) },
]

function indexPage(previews: readonly Preview[]): string {
    const rows = previews.map((preview) => {
        return `<li><a href="${preview.file}.html">${escapeHtml(preview.label)}</a> · <a href="${preview.file}.txt">text</a><br><small>${escapeHtml(preview.email.subject)}</small></li>`
    })

    return `<!doctype html>
<html lang="en-IE">
<head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><title>Email preview · Last Man Standing</title></head>
<body style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:520px;margin:24px auto;padding:0 12px;line-height:1.6">
<h1>Email preview</h1>
<p>Run <code>pnpm dev</code> to see the images.</p>
<ul>${rows.join('\n')}</ul>
</body>
</html>`
}

function openInBrowser(path: string): void {
    const command = process.platform === 'darwin' ? 'open' : 'xdg-open'
    spawn(command, [path], { stdio: 'ignore', detached: true }).unref()
}

function main(): number {
    rmSync(OUT, { recursive: true, force: true })
    mkdirSync(OUT, { recursive: true })

    for (const preview of PREVIEWS) {
        writeFileSync(join(OUT, `${preview.file}.html`), preview.email.html)
        writeFileSync(join(OUT, `${preview.file}.txt`), `Subject: ${preview.email.subject}\n\n${preview.email.text}\n`)
    }

    const index = join(OUT, 'index.html')
    writeFileSync(index, indexPage(PREVIEWS))
    console.log(`Wrote ${PREVIEWS.length} emails to ${OUT}`)

    if (values['no-open']) {
        return 0
    }

    openInBrowser(index)
    return 0
}

process.exitCode = main()
