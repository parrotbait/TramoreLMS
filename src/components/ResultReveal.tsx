// Created by Claude driven by Eddie Long on 2026-11-30.
//
// The first time a player comes back after a week has settled, say how it went. The player
// layout shows it, so it appears on Pick, Picks or Standings, whichever they open first.
//   - Through: “You’re through!” with a short burst of confetti. It closes by
//     itself after a couple of seconds, or on a tap.
//   - Out: a clear “You’re out” that stays until the player taps OK. No confetti.
//   - Everyone went out and stays in: a short note, no confetti.
// It shows once for each player and week. The browser remembers that it was seen.

'use client'

import { useEffect, useState } from 'react'

import type { SettledResult } from '@/view-models/pick-screen-extras'

const STORAGE_PREFIX = 'lms-result-seen:'
const THROUGH_SHOWN_MS = 2800
const COLOURS = ['bg-maroon', 'bg-gold', 'bg-surface', 'bg-gold', 'bg-maroon']

interface Piece {
    readonly left: number
    readonly delay: number
    readonly duration: number
    readonly size: number
    readonly colour: string
    readonly drift: number
    readonly spin: number
}

function makePieces(): readonly Piece[] {
    return Array.from({ length: 44 }, (_, index) => {
        return {
            left: Math.random() * 100,
            delay: Math.random() * 0.5,
            duration: 1.1 + Math.random() * 0.9,
            size: 6 + Math.random() * 7,
            colour: COLOURS[index % COLOURS.length] ?? 'bg-gold',
            drift: (Math.random() - 0.5) * 120,
            spin: 360 + Math.random() * 540,
        }
    })
}

/** The browser may refuse storage (private mode). Then nothing is shown rather than every visit. */
function markSeen(key: string): boolean {
    try {
        if (window.localStorage.getItem(STORAGE_PREFIX + key) !== null) {
            return false
        }

        window.localStorage.setItem(STORAGE_PREFIX + key, '1')
        return true
    } catch {
        return false
    }
}

export function ResultReveal({ result }: { readonly result: SettledResult | null }) {
    const [isOpen, setIsOpen] = useState(false)
    const [pieces, setPieces] = useState<readonly Piece[]>([])
    const resultKey = result?.key
    const kind = result?.kind

    useEffect(() => {
        if (resultKey === undefined || !markSeen(resultKey)) {
            return
        }

        setIsOpen(true)
        if (kind === 'through') {
            setPieces(makePieces())
        }
    }, [resultKey, kind])

    useEffect(() => {
        if (!isOpen || kind === 'out') {
            return
        }

        const timer = setTimeout(() => {
            setIsOpen(false)
        }, THROUGH_SHOWN_MS)
        return () => {
            clearTimeout(timer)
        }
    }, [isOpen, kind])

    if (result === null || !isOpen) {
        return null
    }

    const isOut = result.kind === 'out'

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={result.headline}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-6"
            onClick={() => {
                setIsOpen(false)
            }}
        >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
                {pieces.map((piece, index) => {
                    return (
                        <span
                            key={index}
                            className={`absolute top-0 block rounded-sm ${piece.colour}`}
                            style={{
                                left: `${piece.left}%`,
                                width: piece.size,
                                height: piece.size * 1.6,
                                animation: `confetti-fall ${piece.duration}s ease-in ${piece.delay}s both`,
                                ['--confetti-drift' as string]: `${piece.drift}px`,
                                ['--confetti-spin' as string]: `${piece.spin}deg`,
                            }}
                        />
                    )
                })}
            </div>

            <div
                className={`relative w-full max-w-sm rounded-3xl px-6 py-8 text-center shadow-2xl motion-safe:animate-[reveal-pop_0.25s_ease-out] ${
                    isOut ? 'bg-maroon text-on-maroon' : 'bg-gold text-on-gold'
                }`}
            >
                <p className="text-5xl" aria-hidden="true">{isOut ? '😔' : result.kind === 'staysIn' ? '🤝' : '🎉'}</p>
                <h2 className="mt-2 text-3xl font-extrabold">{result.headline}</h2>
                <p className="mt-2 text-base">{result.detail}</p>
                {isOut
                    ? (
                        <button
                            type="button"
                            autoFocus
                            className="mt-5 min-h-12 w-full rounded-xl bg-surface px-4 py-3 font-bold text-ink"
                            onClick={() => {
                                setIsOpen(false)
                            }}
                        >
                            OK
                        </button>
                    )
                    : <p className="mt-4 text-xs opacity-75">Tap to close</p>}
            </div>
        </div>
    )
}
