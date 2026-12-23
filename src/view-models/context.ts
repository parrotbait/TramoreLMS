// Created by Claude driven by Eddie Long on 2026-10-31.
//
// Shared input for every view model. The preview builds one from the
// simulator. The real pages will build one from the database.

import type { EntryId, Fixture, GameState, Standings, TeamId } from '@/engine'
import type { FormResult } from '@/feeds/form'

/** A club’s place in the league and its recent results, for the pick screen. */
export interface TeamStanding {
    readonly position: number
    /** Oldest first. */
    readonly form: readonly FormResult[]
}

/** A game that is being played now. */
export interface LiveInfo {
    /** The score right now, or `null` if the feed has not given one. */
    readonly score: { readonly home: number; readonly away: number } | null
    readonly isHalfTime: boolean
    /** The match minute, when the feed gives it. Nothing needs it yet, so it may be `null`. */
    readonly minute: number | null
}

export interface ViewContext {
    readonly state: GameState
    readonly standings: Standings
    readonly now: Date
    readonly nameOf: (entryId: EntryId) => string
    readonly plMatchdayOf: (weekNumber: number) => number
    /** Public URL of the club crest, or `null` to show initials. */
    readonly crestOf: (teamId: TeamId) => string | null
    /** The club’s league position and form. Left out, or `null`, when there is no table to show. */
    readonly standingOf?: (teamId: TeamId) => TeamStanding | null
    /** The game with this id, if it is being played now. Left out, or `null`, when it is not. */
    readonly liveOf?: (fixtureId: string) => LiveInfo | null
}

export function teamNameOf(context: ViewContext, teamId: TeamId | null): string {
    if (teamId === null) {
        return 'Pass'
    }

    return context.state.teams.find((team) => {
        return team.id === teamId
    })?.fullName ?? teamId
}

export function fixturesOf(context: ViewContext, weekNumber: number): readonly Fixture[] {
    return context.state.fixtures
        .filter((fixture) => {
            return fixture.week === weekNumber
        })
        .sort((left, right) => {
            return left.kickoffAt.getTime() - right.kickoffAt.getTime()
        })
}

export function fixtureLabelOf(context: ViewContext, fixture: Fixture): string {
    return `${teamNameOf(context, fixture.homeTeamId)} v ${teamNameOf(context, fixture.awayTeamId)}`
}

/** For example “2–1”, “Moved”, “Called off”, or `null` when not played yet. Same words as the rules page. */
export function fixtureScoreLabel(fixture: Fixture): string | null {
    if (fixture.override !== undefined) {
        return fixture.override.kind === 'void'
            ? 'Called off'
            : `${fixture.override.home}–${fixture.override.away}`
    }

    switch (fixture.state.kind) {
        case 'scheduled':
            return null
        case 'postponed':
            return 'Moved'
        case 'abandoned':
            return 'Stopped'
        case 'finished':
            return `${fixture.state.home}–${fixture.state.away}`
    }
}
