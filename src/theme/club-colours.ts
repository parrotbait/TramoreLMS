// Created by Claude driven by Eddie Long on 2026-12-06.
//
// Each Premier League club’s main colour, for the team a player has picked.
// The text on it is chosen by contrast, never by hand, so it stays readable
// whatever the colour. The crest sits on a white disc (see the pick screen),
// so a blue crest never vanishes on a blue button.
//
// The keys are the same slugs as the crest files. A club not listed here, for
// example one promoted next season, falls back to the site’s own maroon.

import { slug } from '@/lib/slug'

import { colours } from './tokens'

const CLUB_COLOURS: Readonly<Record<string, string>> = {
    'arsenal': '#E10008',
    'aston-villa': '#670E36',
    'bournemouth': '#DA291C',
    'brentford': '#E30613',
    'brighton-and-hove-albion': '#0057B8',
    'burnley': '#6C1D45',
    'chelsea': '#034694',
    'coventry-city': '#59CBE8',
    'crystal-palace': '#1B458F',
    'everton': '#003399',
    'fulham': '#111111',
    'hull-city': '#F5A12D',
    'ipswich-town': '#3A64A3',
    'leeds-united': '#1D428A',
    'liverpool': '#C8102E',
    'manchester-city': '#6CABDD',
    'manchester-united': '#DA291C',
    'newcastle-united': '#241F20',
    'nottingham-forest': '#DD0000',
    'sunderland': '#DE1429',
    'tottenham-hotspur': '#FFFFFF',
}

const LIGHT_TEXT = '#FFFFFF'
const DARK_TEXT = '#1A1A1A'
/** WCAG AA for normal text. */
export const MINIMUM_CONTRAST = 4.5

export interface SelectedStyle {
    readonly background: string
    readonly text: string
    /** A soft edge in the text colour, so the button stands out from the page in light and dark mode. */
    readonly border: string
}

function channel(value: number): number {
    const scaled = value / 255
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4
}

/** Relative luminance, 0 (black) to 1 (white). */
export function luminanceOf(hex: string): number {
    const value = Number.parseInt(hex.replace('#', ''), 16)
    const red = (value >> 16) & 0xff
    const green = (value >> 8) & 0xff
    const blue = value & 0xff

    return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
}

/** The WCAG contrast ratio of two colours, 1 to 21. */
export function contrastBetween(first: string, second: string): number {
    const [lighter, darker] = [luminanceOf(first), luminanceOf(second)].sort((left, right) => {
        return right - left
    })

    return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05)
}

/** White or near-black, whichever reads better on this colour. */
export function readableOn(background: string): string {
    return contrastBetween(background, LIGHT_TEXT) >= contrastBetween(background, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT
}

/** The look of a picked team’s button. The club’s colour, or the site’s maroon if we don’t know it. */
export function selectedStyleFor(teamName: string): SelectedStyle {
    const background = CLUB_COLOURS[slug(teamName)] ?? colours.maroon
    const text = readableOn(background)

    return { background, text, border: `${text}99` }
}

/** For the tests: every club we have a colour for. */
export const clubSlugs: readonly string[] = Object.keys(CLUB_COLOURS)

export function clubColourOf(teamName: string): string | null {
    return CLUB_COLOURS[slug(teamName)] ?? null
}
