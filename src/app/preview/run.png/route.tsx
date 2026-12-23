// Created by Claude driven by Eddie Long on 2026-12-23.
//
// Development only. The “My run” card for the preview's made-up player, so Share my run can be tried
// without a database.

import { ImageResponse } from 'next/og'

import { isPreviewEnabled } from '@/preview/enabled'
import { YOU, getPreview, viewContextOf } from '@/preview/store'
import { loadImageAssets } from '@/share/assets'
import { IMAGE_WIDTH, runImage } from '@/share/images'
import { runImageModel } from '@/share/run'

export const dynamic = 'force-dynamic'

export async function GET(): Promise<Response> {
    if (!isPreviewEnabled()) {
        return new Response('Not found.', { status: 404 })
    }

    const model = runImageModel(viewContextOf(await getPreview()), {
        competitionName: 'Last Man Standing 2026/27',
        siteUrl: 'https://tramorelastmanstanding.ie',
        prizeCents: 30_000,
        buybackFeeCents: 500,
    }, YOU)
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
