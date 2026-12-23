// Created by Claude driven by Eddie Long on 2026-11-04.
//
// Renders both WhatsApp images with next/og and the real asset loader, the
// same way the routes do, and checks they are real PNGs of the right width.
// Set SHARE_PREVIEW_DIR to also save them for a look.

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { ImageResponse } from 'next/og'
import { describe, expect, it } from 'vitest'

import { computeStandings } from '@/engine'
import { afterWeek, beforeCutoff, buildState } from '@/engine/testing/builder'
import type { ViewContext } from '@/view-models/context'

import { loadImageAssets } from '../assets'
import { IMAGE_WIDTH, fixturesImage, picksImage, runImage, statusImage } from '../images'
import { fixturesImageModel, picksImageModel, statusImageModel } from '../models'
import type { RunImageModel, RunWeek } from '../run'

const settings = {
    competitionName: 'Last Man Standing 2026/27',
    siteUrl: 'https://tramorelastmanstanding.ie',
    prizeCents: 30_000,
    buybackFeeCents: 500,
}

const names = ['Aoife K', 'Bríd Ó', 'Ciarán M', 'Dara L', 'Éabha R', 'Fionn T', 'Gráinne S', 'Hugh B', 'Íde C', 'Jack W', 'Kate D', 'Liam O’S']
const state = buildState({
    weeks: [
        { fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '1-1'], ['Liverpool', 'Brentford', '0-1']] },
        { fixtures: [['Arsenal', 'Everton'], ['Chelsea', 'Fulham']] },
    ],
    entries: names,
    picks: Object.fromEntries(names.map((name, index) => {
        return [name, [['Arsenal', 'Arsenal', 'Brentford', 'Chelsea', 'Everton', 'Liverpool'][index % 6] ?? 'Arsenal']]
    })),
})
const slugs: Record<string, string> = { Arsenal: 'arsenal', Chelsea: 'chelsea', Everton: 'everton', Liverpool: 'liverpool', Brentford: 'brentford' }
const now = afterWeek(1)
const context: ViewContext = {
    state,
    standings: computeStandings(state, now),
    now,
    nameOf: (entryId) => {
        return entryId
    },
    plMatchdayOf: (weekNumber) => {
        return weekNumber + 11
    },
    crestOf: (teamId) => {
        const slug = slugs[teamId]
        return slug === undefined ? null : `/crests/${slug}.png`
    },
}

async function render(element: { element: React.ReactElement; height: number }): Promise<Buffer> {
    const response = new ImageResponse(element.element, { width: IMAGE_WIDTH, height: element.height })
    return Buffer.from(await response.arrayBuffer())
}

function pngSize(png: Buffer): { width: number; height: number } {
    return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

describe('loadImageAssets', () => {
    it('reads only crests and the logo, and leaves a gap for anything else', async () => {
        const assets = await loadImageAssets(['/../.env.local', '/crests/../../package.json', '/crests/not-a-team.png'])

        expect(assets.crestOf('/../.env.local')).toBeNull()
        expect(assets.crestOf('/crests/../../package.json')).toBeNull()
        expect(assets.crestOf('/crests/not-a-team.png')).toBeNull()
    })
})

describe('WhatsApp images', () => {
    it('renders the status image as a 1080-wide PNG', async () => {
        const assets = await loadImageAssets([])
        expect(assets.logo).toMatch(/^data:image\/png;base64,/)

        const image = statusImage(statusImageModel(context, settings, 1), assets)
        const png = await render(image)

        expect(png.subarray(0, 8)).toEqual(PNG_SIGNATURE)
        expect(pngSize(png)).toEqual({ width: 1080, height: image.height })
        save('status.png', png)
    })

    it('renders the standings for a big field with a wall of dots, and no names', async () => {
        const players = Array.from({ length: 132 }, (_, index) => {
            return `Player with a long name ${index}`
        })
        const teamsPicked = ['Arsenal', 'Arsenal', 'Arsenal', 'Brentford', 'Arsenal', 'Chelsea', 'Everton', 'Liverpool', 'Brentford', 'Arsenal']
        const bigState = buildState({
            weeks: [
                { fixtures: [['Arsenal', 'Chelsea', '2-0'], ['Everton', 'Fulham', '1-1'], ['Liverpool', 'Brentford', '0-1']] },
                { fixtures: [['Arsenal', 'Everton'], ['Chelsea', 'Fulham']] },
            ],
            entries: players,
            picks: Object.fromEntries(players.map((name, index) => {
                return [name, [teamsPicked[index % teamsPicked.length] ?? 'Arsenal']]
            })),
        })
        const bigContext = { ...context, state: bigState, standings: computeStandings(bigState, now) }
        const model = statusImageModel(bigContext, settings, 1)
        const crestPaths = model.outByTeam.flatMap((team) => {
            return team.crestUrl === null ? [] : [team.crestUrl]
        })

        const image = statusImage(model, await loadImageAssets(crestPaths))
        const png = await render(image)

        expect(model.stillInNames).toBeNull()
        expect(model.dots.stillIn + model.dots.outThisWeek).toBe(132)
        expect(pngSize(png)).toEqual({ width: 1080, height: image.height })
        save('status-big.png', png)
    })

    it('renders the picks image as a 1080-wide PNG', async () => {
        const model = picksImageModel(context, settings, 1)
        const crestPaths = model.teams.flatMap((team) => {
            return team.crestUrl === null ? [] : [team.crestUrl]
        })
        const assets = await loadImageAssets(crestPaths)
        expect(assets.crestOf('/crests/arsenal.png')).toMatch(/^data:image\/png;base64,/)

        const image = picksImage(model, assets)
        const png = await render(image)

        expect(png.subarray(0, 8)).toEqual(PNG_SIGNATURE)
        expect(pngSize(png).width).toBe(1080)
        save('picks.png', png)
    })

    it('renders the picks image before the cut-off, with no teams', async () => {
        const early = { ...context, now: beforeCutoff(1), standings: computeStandings(state, beforeCutoff(1)) }
        const image = picksImage(picksImageModel(early, settings, 1), await loadImageAssets([]))
        const png = await render(image)

        expect(png.subarray(0, 8)).toEqual(PNG_SIGNATURE)
        save('picks-early.png', png)
    })

    it('renders a full matchday of games with every crest, as a 1080-wide PNG', async () => {
        // Matchday 16 of 2026/27: 10 games, every club’s real name and crest.
        const matchday = buildState({
            weeks: [{
                fixtures: [
                    ['Brentford', 'Newcastle United'],
                    ['Bournemouth', 'Coventry City'],
                    ['Leeds United', 'Fulham'],
                    ['Manchester City', 'Hull City'],
                    ['Liverpool', 'Tottenham Hotspur'],
                    ['Brighton & Hove Albion', 'Ipswich Town'],
                    ['Nottingham Forest', 'Everton'],
                    ['Sunderland', 'Crystal Palace'],
                    ['Arsenal', 'Manchester United'],
                    ['Chelsea', 'Aston Villa'],
                ],
            }],
            entries: [],
        })
        const matchdayContext: ViewContext = {
            ...context,
            state: matchday,
            now: beforeCutoff(1),
            standings: computeStandings(matchday, beforeCutoff(1)),
            crestOf: (teamId) => {
                return `/crests/${teamId.toLowerCase().replaceAll('&', 'and').replaceAll(/\s+/g, '-')}.png`
            },
        }
        const model = fixturesImageModel(matchdayContext, settings, 1)
        const crestPaths = model.days.flatMap((day) => {
            return day.games.flatMap((game) => {
                return [game.home.crestUrl, game.away.crestUrl].flatMap((path) => {
                    return path === null ? [] : [path]
                })
            })
        })
        const assets = await loadImageAssets(crestPaths)
        expect(crestPaths).toHaveLength(20)
        for (const path of crestPaths) {
            expect(assets.crestOf(path), path).toMatch(/^data:image\/png;base64,/)
        }

        const image = fixturesImage(model, assets)
        const png = await render(image)

        expect(png.subarray(0, 8)).toEqual(PNG_SIGNATURE)
        expect(pngSize(png)).toEqual({ width: 1080, height: image.height })
        save('fixtures.png', png)
    })
})

describe('the My run card', () => {
    const CLUBS = [
        'arsenal', 'liverpool', 'brighton-and-hove-albion', 'chelsea', 'brentford', 'leeds-united', 'manchester-city',
        'newcastle-united', 'tottenham-hotspur', 'fulham', 'everton', 'aston-villa', 'sunderland', 'hull-city',
        'crystal-palace', 'bournemouth', 'nottingham-forest', 'ipswich-town', 'coventry-city', 'manchester-united',
    ]
    function modelOf(weeks: number, outInLast: boolean): RunImageModel {
        const run = Array.from({ length: weeks }, (_, index): RunWeek => {
            const club = CLUBS[index % CLUBS.length] ?? 'arsenal'
            return {
                week: index + 1,
                teamName: club,
                crestUrl: `/crests/${club}.png`,
                result: outInLast && index === weeks - 1 ? 'out' : 'through',
            }
        })
        return {
            title: 'Last Man Standing 2026/27',
            playerName: 'Aoife K',
            headline: outInLast ? `Out in Week ${weeks}` : 'Still standing',
            subline: outInLast ? `Lasted ${weeks - 1} weeks. Blame the referee.` : `Survived ${weeks} weeks in a row`,
            weeks: run,
            standingLine: outInLast ? '61 of 132 still standing' : weeks > 20 ? '3 of 132 still standing' : '61 of 132 still standing',
            footer: 'Prize €300.00 · tramorelastmanstanding.ie',
            isOut: outInLast,
        }
    }

    for (const [name, weeks, isOut] of [['6 weeks', 6, false], ['10 weeks', 10, false], ['23 weeks', 23, false], ['out in 7', 7, true]] as const) {
        it(`renders ${name} as a 1080-wide PNG`, async () => {
            const model = modelOf(weeks, isOut)
            const assets = await loadImageAssets(model.weeks.flatMap((week) => {
                return week.crestUrl === null ? [] : [week.crestUrl]
            }))

            const image = runImage(model, assets)
            const png = await render(image)

            expect(png.subarray(0, 8)).toEqual(PNG_SIGNATURE)
            expect(pngSize(png)).toEqual({ width: 1080, height: image.height })
            save(`run-${weeks}${isOut ? '-out' : ''}.png`, png)
        })
    }
})

function save(fileName: string, png: Buffer) {
    const directory = process.env['SHARE_PREVIEW_DIR']
    if (directory !== undefined && directory !== '') {
        writeFileSync(join(directory, fileName), png)
    }
}
