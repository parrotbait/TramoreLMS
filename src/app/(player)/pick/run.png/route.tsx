// Created by Claude driven by Eddie Long on 2026-12-23.
//
// The player's “My run” card as an image (PNG), to share. Only the signed-in player's own run: it is
// made from the entry they have chosen with the switcher, which is checked as theirs on every request.
// It holds weeks whose picks can be seen, never one that can still be changed.

import { ImageResponse } from 'next/og'

import { currentSession, siteUrl } from '@/auth/session'
import { loadPlayerPage } from '@/player/load'
import { loadImageAssets } from '@/share/assets'
import { IMAGE_WIDTH, runImage } from '@/share/images'
import { runImageModel } from '@/share/run'

export const dynamic = 'force-dynamic'

export async function GET(): Promise<Response> {
    // An image address should answer plainly, not send someone to a sign-in page.
    if (await currentSession() === null) {
        return new Response('Sign in to share your run.', { status: 401 })
    }

    const page = await loadPlayerPage()
    if (page.kind !== 'ready') {
        return new Response('You need a paid entry to share a run.', { status: 403 })
    }

    const model = runImageModel(page.context, {
        competitionName: page.entry.competitionName,
        siteUrl: siteUrl(),
        prizeCents: page.prizeCents,
        buybackFeeCents: page.buybackFeeCents,
    }, page.entry.entryId)
    if (model === null) {
        return new Response('Your run shows here once the first cut-off has passed.', { status: 404 })
    }

    const crestPaths = model.weeks.flatMap((week) => {
        return week.crestUrl === null ? [] : [week.crestUrl]
    })
    const image = runImage(model, await loadImageAssets(crestPaths))

    return new ImageResponse(image.element, {
        width: IMAGE_WIDTH,
        height: image.height,
        headers: { 'cache-control': 'private, no-store' },
    })
}
