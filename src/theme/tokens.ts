// Created by Claude driven by Eddie Long on 2026-10-31.
//
// The only place colour values live (PLAN.md section 3a).
// Sampled from public/brand/logo-shield.png.
// Contrast: white on maroon 10.7:1. Near-black on gold 8.8:1. Never white on gold (2.0:1).
// The form circles carry a white letter: on win green 5.4:1, on draw grey 4.5:1, on loss red 5.6:1.

export const colours = {
    maroon: '#830000',
    gold: '#EBAD0A',
    onMaroon: '#FFFFFF',
    onGold: '#1A1A1A',
    surface: '#FFFFFF',
    subtle: '#F7F4EE',
    line: '#E3DED4',
    text: '#1A1A1A',
    muted: '#6B6B6B',
    formWin: '#187A33',
    formDraw: '#767676',
    formLoss: '#C62828',
} as const

export const brand = {
    clubName: 'Tramore Athletic',
    fundraisingLine: 'Tramore Athletic Fundraiser',
    logoPath: '/brand/logo-shield.png',
    contactEmail: 'tramoreathleticsecretary@gmail.com',
    /** The subject the Contact link fills in. */
    contactSubject: 'Tramore Last Man Standing 2026/27',
    /** The players’ WhatsApp group. Player emails link to it. */
    whatsAppGroupUrl: 'https://chat.whatsapp.com/G5bAEFLYXfrEOQPNfS9zyF?s=cl&p=i&iam=2',
} as const

/** CSS custom properties for the root element. globals.css maps them into Tailwind. */
export const themeVariables: Readonly<Record<string, string>> = {
    '--colour-maroon': colours.maroon,
    '--colour-gold': colours.gold,
    '--colour-on-maroon': colours.onMaroon,
    '--colour-on-gold': colours.onGold,
    '--colour-surface': colours.surface,
    '--colour-subtle': colours.subtle,
    '--colour-line': colours.line,
    '--colour-text': colours.text,
    '--colour-muted': colours.muted,
    '--colour-form-win': colours.formWin,
    '--colour-form-draw': colours.formDraw,
    '--colour-form-loss': colours.formLoss,
}
