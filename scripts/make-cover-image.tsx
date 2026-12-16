// Created by Claude driven by Eddie Long on 2026-12-11.
//
// Makes the cover image for publicity posts: the Tramore Athletic shield over a
// darkened wall of Premier League crests, with “Last Man Standing” in club gold.
//
//   node --import tsx scripts/make-cover-image.tsx <output-folder>
//
// Writes two PNGs: 2400 × 1350 (sharp on any screen) and 1600 × 900. Both 16:9.

import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { ImageResponse } from 'next/og'

import { brand, colours } from '@/theme/tokens'

const SIZES = [
    { width: 2400, height: 1350 },
    { width: 1600, height: 900 },
] as const

/** DIN Condensed is tall and narrow, like a football programme. It ships with macOS. */
const HEADLINE_FONT = '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf'
const BODY_FONT = '/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf'

async function dataUri(path: string): Promise<string> {
    return `data:image/png;base64,${(await readFile(path)).toString('base64')}`
}

async function main(): Promise<number> {
    const folder = process.argv[2]
    if (folder === undefined) {
        console.error('Usage: node --import tsx scripts/make-cover-image.tsx <output-folder>')
        return 1
    }

    const crestFolder = join(process.cwd(), 'public', 'crests')
    const crestFiles = (await readdir(crestFolder)).filter((name) => {
        return name.endsWith('.png')
    }).sort()
    const crests = await Promise.all(crestFiles.map((name) => {
        return dataUri(join(crestFolder, name))
    }))
    const logo = await dataUri(join(process.cwd(), 'public', brand.logoPath))
    const fonts = [
        { name: 'Headline', data: await readFile(HEADLINE_FONT), weight: 700 as const, style: 'normal' as const },
        { name: 'Body', data: await readFile(BODY_FONT), weight: 700 as const, style: 'normal' as const },
    ]

    for (const { width, height } of SIZES) {
        const scale = width / 2400
        const image = new ImageResponse(cover(width, height, scale, crests, logo), { width, height, fonts })
        const path = join(folder, `tramore-last-man-standing-cover-${width}x${height}.png`)
        await writeFile(path, Buffer.from(await image.arrayBuffer()))
        console.log(`Wrote ${path}`)
    }

    return 0
}

function cover(width: number, height: number, scale: number, crests: readonly string[], logo: string) {
    const crestSize = Math.round(150 * scale)
    const gap = Math.round(70 * scale)
    // A wall a little bigger than the picture, so no edge shows. Every other row is shifted
    // half a crest, like brickwork.
    const columns = Math.ceil(width / (crestSize + gap)) + 2
    const rows = Math.ceil(height / (crestSize + gap)) + 1
    const wall = Array.from({ length: rows }, (_, row) => {
        return Array.from({ length: columns }, (_, column) => {
            // Each row starts at a different crest, so the same club never lines up.
            return crests[(row * 7 + column) % crests.length] ?? ''
        })
    })
    const logoHeight = Math.round(560 * scale)
    const logoWidth = Math.round(logoHeight * (1183 / 1203))

    return (
        <div
            style={{
                width,
                height,
                display: 'flex',
                position: 'relative',
                overflow: 'hidden',
                backgroundColor: '#0d0000',
                fontFamily: 'Body',
            }}
        >
            <div
                style={{
                    position: 'absolute',
                    left: -crestSize,
                    top: -Math.round(crestSize / 2),
                    display: 'flex',
                    flexDirection: 'column',
                    gap,
                }}
            >
                {wall.map((line, row) => {
                    return (
                        <div
                            key={row}
                            style={{ display: 'flex', flexShrink: 0, gap, marginLeft: row % 2 === 0 ? 0 : Math.round((crestSize + gap) / 2) }}
                        >
                            {line.map((src, column) => {
                                // eslint-disable-next-line @next/next/no-img-element
                                return <img key={column} src={src} width={crestSize} height={crestSize} style={{ flexShrink: 0 }} alt="" />
                            })}
                        </div>
                    )
                })}
            </div>

            {/* Darken the wall, deepest at the edges, with a warm maroon glow behind the shield. */}
            <div
                style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width,
                    height,
                    display: 'flex',
                    backgroundColor: 'rgba(12,0,0,0.80)',
                }}
            />
            <div
                style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width,
                    height,
                    display: 'flex',
                    backgroundImage: 'radial-gradient(circle at 50% 45%, rgba(131,0,0,0.55) 0%, rgba(131,0,0,0.0) 55%)',
                }}
            />

            <div
                style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width,
                    height,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logo} width={logoWidth} height={logoHeight} alt="" />
                <div
                    style={{
                        marginTop: Math.round(36 * scale),
                        fontFamily: 'Headline',
                        fontSize: Math.round(230 * scale),
                        lineHeight: 1,
                        letterSpacing: Math.round(6 * scale),
                        color: colours.gold,
                        textTransform: 'uppercase',
                        textShadow: `0 ${Math.round(6 * scale)}px ${Math.round(24 * scale)}px rgba(0,0,0,0.8)`,
                    }}
                >
                    Last Man Standing
                </div>
                <div
                    style={{
                        marginTop: Math.round(18 * scale),
                        width: Math.round(520 * scale),
                        height: Math.max(2, Math.round(5 * scale)),
                        backgroundColor: colours.gold,
                        borderRadius: 4,
                    }}
                />
                <div
                    style={{
                        marginTop: Math.round(26 * scale),
                        fontSize: Math.round(56 * scale),
                        color: '#FFFFFF',
                        letterSpacing: Math.round(3 * scale),
                    }}
                >
                    {`${brand.clubName} Fundraiser · 2026/27`}
                </div>
            </div>
        </div>
    )
}

main().then((code) => {
    process.exit(code)
}, (error: unknown) => {
    console.error(error)
    process.exit(1)
})
