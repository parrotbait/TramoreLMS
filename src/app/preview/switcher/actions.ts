// Created by Claude driven by Eddie Long on 2026-12-22.
//
// Development only. The action for the switcher demo. Slow on purpose, so the “Switching…” state can be seen.

'use server'

import { revalidatePath } from 'next/cache'
import { notFound } from 'next/navigation'

import { isPreviewEnabled } from '@/preview/enabled'
import { DEMO_SWITCH_MS, selectDemoEntry } from '@/preview/switcher-demo'

export async function previewSwitchPlayer(formData: FormData) {
    if (!isPreviewEnabled()) {
        notFound()
    }

    await new Promise((resolve) => {
        setTimeout(resolve, DEMO_SWITCH_MS)
    })
    selectDemoEntry(String(formData.get('entryId') ?? ''))
    revalidatePath('/preview/switcher')
}
