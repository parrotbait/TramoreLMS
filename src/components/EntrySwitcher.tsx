// Created by Claude driven by Eddie Long on 2026-11-03.
//
// Switches between paid entries on one email, for example a parent playing
// alongside a child. Shown only when there is more than one.
//
// Switching asks the server and then redraws the page, which takes a moment. While it works the
// select is locked, “Switching…” shows with a spinner, and the page below fades and ignores taps
// (the rule for [data-switching] in globals.css), so it is clear something is happening.

'use client'

import { useRef } from 'react'
import { useFormStatus } from 'react-dom'

import { Spinner } from '@/components/Spinner'
import { SubmitButton } from '@/components/SubmitButton'
import type { MyEntry } from '@/entries/gate'

interface EntrySwitcherProps {
    readonly entries: readonly MyEntry[]
    readonly selectedId: string
    readonly action: (formData: FormData) => Promise<void>
}

export function EntrySwitcher({ entries, selectedId, action }: EntrySwitcherProps) {
    const form = useRef<HTMLFormElement>(null)
    if (entries.length < 2) {
        return null
    }

    return (
        <form ref={form} action={action} className="mx-auto flex max-w-md items-center gap-2 px-4 pb-2 text-sm text-on-maroon">
            <SwitcherFields
                entries={entries}
                selectedId={selectedId}
                onChange={() => {
                    form.current?.requestSubmit()
                }}
            />
            <noscript>
                <SubmitButton pendingLabel="Switching…" className="rounded-lg bg-gold px-2 py-1 font-semibold text-on-gold">
                    Switch
                </SubmitButton>
            </noscript>
        </form>
    )
}

/** Inside the form, so it can ask whether the form is being sent. */
function SwitcherFields({ entries, selectedId, onChange }: {
    readonly entries: readonly MyEntry[]
    readonly selectedId: string
    readonly onChange: () => void
}) {
    const { pending } = useFormStatus()

    return (
        <>
            <label htmlFor="entry-switcher" className="shrink-0">Playing as</label>
            {/* The key rebuilds the select when the entry changes. React 19 resets a form's fields to their
                defaultValue after an action, which would put the old player back. The choice is read
                before the select is locked, so locking it here does not lose it. */}
            <select
                key={selectedId}
                id="entry-switcher"
                name="entryId"
                defaultValue={selectedId}
                disabled={pending}
                onChange={onChange}
                className="min-h-9 min-w-0 flex-1 rounded-lg bg-surface px-2 font-semibold text-ink disabled:opacity-70"
            >
                {entries.map((entry) => {
                    return <option key={entry.entryId} value={entry.entryId}>{entry.displayName}</option>
                })}
            </select>
            {/* Always there, with room for “Switching…”, so nothing moves when it shows. */}
            <span role="status" className="flex w-[5.5rem] shrink-0 items-center gap-1.5 text-xs font-semibold">
                {pending
                    ? (
                        <>
                            <span data-switching className="contents" />
                            <Spinner className="h-4 w-4" />
                            Switching…
                        </>
                    )
                    : null}
            </span>
        </>
    )
}
