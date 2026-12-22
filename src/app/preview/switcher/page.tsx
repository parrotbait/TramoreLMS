// Created by Claude driven by Eddie Long on 2026-12-22.
//
// Development only. Try the player switcher without a database. Pick another player from the
// list: the switch takes 2.5 seconds here on purpose. Watch for “Switching…” beside the list
// and the page below fading, then the new player arriving.

import { EntrySwitcher } from '@/components/EntrySwitcher'
import { DEMO_SWITCH_MS, DEMO_ENTRIES, selectedDemoEntry } from '@/preview/switcher-demo'

import { previewSwitchPlayer } from './actions'

export default function PreviewSwitcherPage() {
    const selected = selectedDemoEntry()

    return (
        <div className="space-y-4">
            <div className="-mx-4 -mt-4 bg-maroon pt-2">
                <EntrySwitcher entries={DEMO_ENTRIES} selectedId={selected.entryId} action={previewSwitchPlayer} />
            </div>

            <div data-dim-while-switching className="mx-auto max-w-md space-y-3">
                <section className="rounded-2xl bg-gold px-4 py-3 text-on-gold">
                    <p className="text-xs font-semibold uppercase tracking-wide">Playing as</p>
                    <h2 className="text-2xl font-bold">{selected.displayName}</h2>
                </section>
                <p className="text-sm text-muted">
                    Pick another player above. The switch takes {DEMO_SWITCH_MS / 1000} seconds here,
                    so you can see it work. The real one takes a fraction of a second.
                </p>
            </div>
        </div>
    )
}
