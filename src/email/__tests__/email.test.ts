// Created by Claude driven by Eddie Long on 2026-11-01.

import { describe, expect, it } from 'vitest'

import { brand, colours } from '@/theme/tokens'

import { mailerFromEnv, withLogging } from '../mailer'
import type { EmailContent } from '../templates'
import { addedEntryEmail, alertEmail, demoInviteEmail, reminderEmail, signInEmail, signUpEmail, welcomeEmail } from '../templates'

const link = 'https://tramorelastmanstanding.ie/auth/verify?token=abc&next=%2Fpick'

describe('signInEmail', () => {
    it('gives players the link and the 30-minute limit', () => {
        const email = signInEmail(link, 'signin')
        expect(email.subject).toBe('Your sign-in link · Last Man Standing')
        expect(email.text).toContain(link)
        expect(email.text).toContain('30 minutes')
        expect(email.text).toContain('Tramore Athletic Fundraiser')
    })

    it('gives admins the 15-minute limit', () => {
        const email = signInEmail(link, 'admin')
        expect(email.subject).toContain('admin')
        expect(email.text).toContain('15 minutes')
    })

    it('escapes the link in the HTML', () => {
        const email = signInEmail(link, 'signin')
        expect(email.html).toContain('token=abc&amp;next=%2Fpick')
        expect(email.html).not.toContain('token=abc&next')
    })

    it('uses smart quotes in the wording', () => {
        expect(signInEmail(link, 'signin').text).toContain('Here’s your link')
    })
})

describe('reminderEmail', () => {
    const details = { weekNumber: 3, plMatchday: 14, cutoffLabel: 'Sat 21 Nov, 11:30', entryNames: ['Aoife K'] }

    it('gives the week, the cut-off and the link', () => {
        const email = reminderEmail(link, details)
        expect(email.subject).toBe('Week 3 pick needed by Sat 21 Nov, 11:30 · Last Man Standing')
        expect(email.text).toContain('You haven’t made your Week 3 pick yet (PL Matchday 14).')
        expect(email.text).toContain('Entry: Aoife K')
        expect(email.text).toContain('The cut-off is Sat 21 Nov, 11:30.')
        expect(email.text).toContain(link)
        expect(email.text).toContain('You can use the link once, until the cut-off.')
    })

    it('lists every entry on the email that hasn’t picked', () => {
        const email = reminderEmail(link, { ...details, entryNames: ['Aoife K', 'Aoife’s Dad'] })
        expect(email.text).toContain('Entries: Aoife K, Aoife’s Dad')
    })

    it('escapes names in the HTML', () => {
        const email = reminderEmail(link, { ...details, entryNames: ['<b>Kev</b>'] })
        expect(email.html).toContain('&lt;b&gt;Kev&lt;/b&gt;')
        expect(email.html).not.toContain('<b>Kev</b>')
    })
})

describe('alertEmail', () => {
    const page = 'https://tramorelastmanstanding.ie/admin/alerts'

    it('lists each alert with its competition, and links to the alerts page', () => {
        const email = alertEmail(page, [
            { competitionName: 'LMS 2026/27', message: 'The two feeds disagree on the score for Arsenal v Chelsea.' },
            { competitionName: 'LMS 2026/27', message: 'Week 4 has no fixtures.' },
        ])
        expect(email.subject).toBe('2 new alerts · Last Man Standing')
        expect(email.text).toContain('• LMS 2026/27: The two feeds disagree on the score for Arsenal v Chelsea.')
        expect(email.text).toContain('• LMS 2026/27: Week 4 has no fixtures.')
        expect(email.text).toContain(page)
    })

    it('says “alert” for one', () => {
        expect(alertEmail(page, [{ competitionName: 'LMS', message: 'x' }]).subject).toBe('New alert · Last Man Standing')
    })

    it('escapes messages in the HTML', () => {
        const email = alertEmail(page, [{ competitionName: 'LMS', message: '“<b>Kev</b>” paid twice.' }])
        expect(email.html).toContain('&lt;b&gt;Kev&lt;/b&gt;')
        expect(email.html).not.toContain('<b>Kev</b>')
    })
})

describe('demoInviteEmail', () => {
    it('says it is a demo, and gives the link and how long it lasts', () => {
        const email = demoInviteEmail(link, 'Aoife')
        expect(email.subject).toBe('Try the Last Man Standing demo')
        expect(email.text).toContain('Hi Aoife. You’re invited to try the Last Man Standing demo.')
        expect(email.text).toContain('Nothing is real, and no money is taken.')
        expect(email.text).toContain(link)
        expect(email.text).toContain('for 24 hours')
    })

    it('escapes the name in the HTML', () => {
        expect(demoInviteEmail(link, '<b>Kev</b>').html).toContain('&lt;b&gt;Kev&lt;/b&gt;')
    })
})

describe('addedEntryEmail', () => {
    it('says they were added, and gives the link and how long it lasts', () => {
        const email = addedEntryEmail(link, 'Last Man Standing 2026/27', 'Aoife')
        expect(email.subject).toBe('You’re in · Last Man Standing')
        expect(email.text).toContain('You’ve been added to Last Man Standing 2026/27 as “Aoife”.')
        expect(email.text).toContain(link)
        expect(email.text).toContain('for 24 hours')
        expect(email.html).toContain(`href="${link.replace(/&/g, '&amp;')}"`)
    })

    it('does not say a payment worked, as nobody paid online', () => {
        expect(addedEntryEmail(link, 'LMS', 'Aoife').text).not.toContain('payment')
    })

    it('escapes the names in the HTML', () => {
        const email = addedEntryEmail(link, '<i>LMS</i>', '<b>Kev</b>')
        expect(email.html).toContain('&lt;b&gt;Kev&lt;/b&gt;')
        expect(email.html).toContain('&lt;i&gt;LMS&lt;/i&gt;')
        expect(email.html).not.toContain('<b>Kev</b>')
    })
})

describe('signUpEmail', () => {
    const details = {
        displayName: 'Aoife',
        email: 'aoife@example.com',
        competitionName: 'Last Man Standing 2026/27',
        paidBy: 'card',
        amountLabel: '€10.00',
        playerCount: 12,
        entriesUrl: 'https://lms.test/admin/c/abc/entries',
    }

    it('says who joined, what they paid, how many are in, and links to the entries', () => {
        const email = signUpEmail(details)

        expect(email.subject).toBe('New player: Aoife · Last Man Standing')
        expect(email.text).toContain('Aoife has joined Last Man Standing 2026/27.')
        expect(email.text).toContain('Paid €10.00 by card.')
        expect(email.text).toContain('12 players are in.')
        expect(email.text).toContain(details.entriesUrl)
        expect(email.html).toContain(`href="${details.entriesUrl}"`)
    })

    it('says “1 player is in” for the first', () => {
        expect(signUpEmail({ ...details, playerCount: 1 }).text).toContain('1 player is in.')
    })

    it('gives the player’s email, in the body but never in the subject', () => {
        const email = signUpEmail(details)

        expect(email.text).toContain('Email: aoife@example.com')
        expect(email.html).toContain('aoife@example.com')
        expect(email.subject).not.toContain('aoife@example.com')
    })

    it('says it is a buy-back, in the subject, the words and the heading', () => {
        const email = signUpEmail({ ...details, isBuyback: true })

        expect(email.subject).toBe('Buy-back: Aoife · Last Man Standing')
        expect(email.text).toContain('Aoife has bought back in to Last Man Standing 2026/27, for Week 2.')
        expect(email.html).toContain('>Buy-back<')
    })

    it('escapes the email in the HTML', () => {
        const email = signUpEmail({ ...details, email: 'a"<b>@x.com' })

        expect(email.html).toContain('a&quot;&lt;b&gt;@x.com')
        expect(email.html).not.toContain('<b>@x.com')
    })

    it('escapes the name in the HTML', () => {
        const email = signUpEmail({ ...details, displayName: '<b>Kev</b>' })

        expect(email.html).toContain('&lt;b&gt;Kev&lt;/b&gt;')
        expect(email.html).not.toContain('<b>Kev</b>')
    })
})

describe('withLogging', () => {
    const message = { to: 'aoife@gmail.com', subject: 'Your sign-in link', text: 't', html: 'h' }

    function recorder() {
        const lines: string[] = []
        return {
            lines,
            log: {
                info: (line: string) => {
                    lines.push(line)
                },
                error: (line: string) => {
                    lines.push(line)
                },
            },
        }
    }

    it('logs before and after a send, with a shortened address and the time taken', async () => {
        const { lines, log } = recorder()
        const mailer = withLogging({ send: async () => {} }, log)

        await mailer.send(message)

        expect(lines).toHaveLength(2)
        expect(lines[0]).toBe('[email] sending to=a***@gmail.com subject="Your sign-in link"')
        expect(lines[1]).toMatch(/^\[email\] sent to=a\*\*\*@gmail\.com subject="Your sign-in link" ms=\d+$/)
    })

    it('never logs the full address', async () => {
        const { lines, log } = recorder()
        await withLogging({ send: async () => {} }, log).send(message)

        expect(lines.join('\n')).not.toContain('aoife')
    })

    it('logs the failure and still throws', async () => {
        const { lines, log } = recorder()
        const mailer = withLogging({
            send: async () => {
                throw new Error('Invalid login')
            },
        }, log)

        await expect(mailer.send(message)).rejects.toThrow('Invalid login')
        expect(lines[1]).toMatch(/^\[email\] failed .* ms=\d+ error="Invalid login"$/)
    })
})

describe('mailerFromEnv', () => {
    it('defaults to printing in the terminal', () => {
        expect(() => {
            return mailerFromEnv({})
        }).not.toThrow()
    })

    it('needs the Gmail address and app password for gmail', () => {
        expect(() => {
            return mailerFromEnv({ EMAIL_TRANSPORT: 'gmail' })
        }).toThrow('GMAIL_USER and GMAIL_APP_PASSWORD')
    })

    it('rejects an unknown transport', () => {
        expect(() => {
            return mailerFromEnv({ EMAIL_TRANSPORT: 'pigeon' })
        }).toThrow('Unknown EMAIL_TRANSPORT')
    })
})

describe('the WhatsApp group invite', () => {
    const groupUrlInHtml = `href="${brand.whatsAppGroupUrl.replace(/&/g, '&amp;')}"`
    const reminder = { weekNumber: 3, plMatchday: 14, cutoffLabel: 'Sat 21 Nov, 11:30', entryNames: ['Aoife K'] }
    const signUp = {
        displayName: 'Aoife',
        email: 'aoife@example.com',
        competitionName: 'LMS',
        paidBy: 'card',
        amountLabel: '€10.00',
        playerCount: 1,
        entriesUrl: 'https://lms.test/admin/c/abc/entries',
    }

    const playerEmails: readonly [string, EmailContent][] = [
        ['sign-in', signInEmail(link, 'signin')],
        ['welcome', welcomeEmail(link, 'LMS')],
        ['added', addedEntryEmail(link, 'LMS', 'Aoife')],
        ['reminder', reminderEmail(link, reminder)],
    ]

    const otherEmails: readonly [string, EmailContent][] = [
        ['admin sign-in', signInEmail(link, 'admin')],
        ['demo welcome', welcomeEmail(link, 'LMS demo', true)],
        ['demo invite', demoInviteEmail(link, 'Aoife')],
        ['alert', alertEmail('https://lms.test/admin/alerts', [{ competitionName: 'LMS', message: 'x' }])],
        ['sign-up', signUpEmail(signUp)],
    ]

    it.each(playerEmails)('is in the %s email, in the text and the HTML', (_name, email) => {
        expect(email.text).toContain('Join our WhatsApp group for news and chat:')
        expect(email.text).toContain(brand.whatsAppGroupUrl)
        expect(email.html).toContain(groupUrlInHtml)
        expect(email.html).toMatch(/<a class="link" href="[^"]+"[^>]*>Join our WhatsApp group for news and chat<\/a>/)
    })

    it.each(otherEmails)('is not in the %s email', (_name, email) => {
        expect(email.text).not.toContain(brand.whatsAppGroupUrl)
        expect(email.html).not.toContain('WhatsApp')
    })

    it('shows the WhatsApp icon from the site', () => {
        expect(signInEmail(link, 'signin').html).toContain('https://tramorelastmanstanding.ie/brand/whatsapp-email.png')
    })

    it('keeps the link but leaves out the icon when the link has no address', () => {
        const email = signInEmail('not a link', 'signin')
        expect(email.html).not.toContain('whatsapp-email.png')
        expect(email.html).toContain(groupUrlInHtml)
    })
})

describe('the shared look', () => {
    const email = signInEmail(link, 'signin')

    it('shows the club shield from the site, on a white badge', () => {
        expect(email.html).toContain('https://tramorelastmanstanding.ie/brand/logo-shield-email.png')
        expect(email.html).toContain('#FFFFFF')
    })

    it('says which colour schemes it supports, and has dark colours', () => {
        expect(email.html).toContain('<meta name="color-scheme" content="light dark">')
        expect(email.html).toContain('prefers-color-scheme: dark')
        expect(email.html).toContain('[data-ogsc]')
    })

    it('uses the club colours, and sets every colour inline for clients that ignore the style block', () => {
        expect(email.html).toContain(colours.maroon)
        expect(email.html).toContain(colours.gold)
        expect(email.html).toContain(`background:${colours.surface}`)
    })

    it('leaves out the shield, rather than break, when the link has no address', () => {
        expect(signInEmail('not a link', 'signin').html).not.toContain('logo-shield-email')
    })
})
