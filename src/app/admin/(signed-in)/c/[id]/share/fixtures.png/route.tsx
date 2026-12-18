// Created by Claude driven by Eddie Long on 2026-12-18.
//
// The week’s games as an image (PNG) for WhatsApp: crests, Irish kick-off
// times and the cut-off. Admins only.

import { ImageResponse } from 'next/og'

import { requireAdmin } from '@/admin/guard'
import { loadImageAssets } from '@/share/assets'
import { IMAGE_WIDTH, fixturesImage } from '@/share/images'
import { loadShareData, weekParam } from '@/share/load'
import { fixturesImageModel } from '@/share/models'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
    await requireAdmin()
    const { id } = await params
    const { data, settings } = await loadShareData(id)
    const week = weekParam(new URL(request.url).searchParams.get('week'), data.currentWeek ?? 1, data.rows.weeks.length)

    const model = fixturesImageModel(data.context, settings, week)
    const crestPaths = model.days.flatMap((day) => {
        return day.games.flatMap((game) => {
            return [game.home.crestUrl, game.away.crestUrl].flatMap((path) => {
                return path === null ? [] : [path]
            })
        })
    })
    const image = fixturesImage(model, await loadImageAssets(crestPaths))

    return new ImageResponse(image.element, {
        width: IMAGE_WIDTH,
        height: image.height,
        headers: { 'cache-control': 'private, no-store' },
    })
}
