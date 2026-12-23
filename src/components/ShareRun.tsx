// Created by Claude driven by Eddie Long on 2026-12-23.
//
// “Share my run”: a button in “Your picks so far” that opens the player’s own card, with Share and
// Download. Share uses the phone’s share sheet, so WhatsApp is one tap.

'use client'

import { useEffect, useState } from 'react'

import { ImageActions } from '@/components/admin/ShareActions'

/** Where the card is made. Only ever the signed-in player’s own. */
export const RUN_CARD_URL = '/pick/run.png'

export function ShareRun({ cardUrl = RUN_CARD_URL }: { readonly cardUrl?: string }) {
    const [isOpen, setIsOpen] = useState(false)

    return (
        <>
            <button
                type="button"
                onClick={() => {
                    setIsOpen(true)
                }}
                className="min-h-8 rounded-full border-2 border-maroon px-3 text-xs font-bold text-maroon active:scale-95"
            >
                Share my run
            </button>
            {isOpen
                ? (
                    <ShareRunSheet
                        cardUrl={cardUrl}
                        onClose={() => {
                            setIsOpen(false)
                        }}
                    />
                )
                : null}
        </>
    )
}

export function ShareRunSheet({ cardUrl = RUN_CARD_URL, onClose }: {
    readonly cardUrl?: string
    readonly onClose: () => void
}) {
    const [isLoaded, setIsLoaded] = useState(false)
    const [hasFailed, setHasFailed] = useState(false)

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose()
            }
        }
        window.addEventListener('keydown', onKey)
        return () => {
            window.removeEventListener('keydown', onKey)
        }
    }, [onClose])

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Share my run"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center"
            onClick={onClose}
        >
            <div
                className="max-h-[92dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-surface p-4 sm:rounded-3xl"
                onClick={(event) => {
                    event.stopPropagation()
                }}
            >
                <h3 className="text-center text-xl font-bold">Share my run</h3>

                {isLoaded || hasFailed
                    ? null
                    : (
                        <div
                            role="status"
                            className="flex h-64 animate-pulse items-center justify-center rounded-xl bg-line text-sm font-semibold motion-reduce:animate-none"
                        >
                            Making your card…
                        </div>
                    )}

                {hasFailed
                    ? <p role="alert" className="py-6 text-center text-sm">Couldn’t make your card. Try again in a minute.</p>
                    : (
                        // The card is made fresh for each person and each look, so next/image has nothing to optimise.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={cardUrl}
                            alt="Your run so far, a crest for each week"
                            onLoad={() => {
                                setIsLoaded(true)
                            }}
                            onError={() => {
                                setHasFailed(true)
                            }}
                            className={isLoaded ? 'block w-full rounded-xl border border-line' : 'hidden'}
                        />
                    )}

                {isLoaded ? <ImageActions src={cardUrl} fileName="last-man-standing-my-run.png" /> : null}

                <button
                    type="button"
                    onClick={onClose}
                    className="min-h-11 w-full rounded-xl border border-line px-4 font-semibold"
                >
                    Close
                </button>
            </div>
        </div>
    )
}
