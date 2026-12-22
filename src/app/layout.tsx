// Created by Claude driven by Eddie Long on 2026-10-31.

import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import type { CSSProperties, ReactNode } from 'react'

import { SiteFooter } from '@/components/SiteFooter'
import { brand, colours, themeVariables } from '@/theme/tokens'

import './globals.css'

/**
 * The heading font: tall and narrow, like a match programme. The files are kept in the repo
 * (src/app/fonts, see the README there), so a build never needs the internet and a player's
 * browser never asks anyone else for it. They hold the Latin letters, which includes the
 * fadas in Irish names (Seán, Ó Briain).
 */
const displayFont = localFont({
    src: [
        { path: './fonts/barlow-condensed-600.woff2', weight: '600', style: 'normal' },
        { path: './fonts/barlow-condensed-700.woff2', weight: '700', style: 'normal' },
    ],
    variable: '--font-display-face',
    display: 'swap',
})

export const metadata: Metadata = {
    title: `Last Man Standing · ${brand.clubName}`,
    description: `${brand.fundraisingLine}. Pick one Premier League team each week. Last one standing wins.`,
    icons: { apple: '/apple-touch-icon.png' },
}

export const viewport: Viewport = {
    themeColor: colours.maroon,
}

export default function RootLayout({ children }: { readonly children: ReactNode }) {
    return (
        // Browser extensions often add classes to <html> and <body> before React
        // starts. suppressHydrationWarning ignores that on these two elements only.
        <html lang="en-IE" className={displayFont.variable} style={themeVariables as CSSProperties} suppressHydrationWarning>
            <body className="min-h-dvh antialiased" suppressHydrationWarning>
                {children}
                <SiteFooter />
            </body>
        </html>
    )
}
