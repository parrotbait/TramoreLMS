// Created by Claude driven by Eddie Long on 2026-10-31.
//
// The names people say, so a short row fits: “Spurs”, not “Tottenham Hotspur”.

/** The names people say, so a fixture row fits. Any club not listed keeps its name. */
const SHORT_TEAM_NAMES: Readonly<Record<string, string>> = {
    'Brighton & Hove Albion': 'Brighton',
    'Brighton and Hove Albion': 'Brighton',
    'Coventry City': 'Coventry',
    'Hull City': 'Hull',
    'Ipswich Town': 'Ipswich',
    'Leeds United': 'Leeds',
    'Leicester City': 'Leicester',
    'Manchester City': 'Man City',
    'Manchester United': 'Man Utd',
    'Newcastle United': 'Newcastle',
    'Nottingham Forest': 'Nott’m Forest',
    'Sheffield United': 'Sheffield Utd',
    'Tottenham Hotspur': 'Spurs',
    'West Ham United': 'West Ham',
    'Wolverhampton Wanderers': 'Wolves',
}

export function shortTeamName(fullName: string): string {
    return SHORT_TEAM_NAMES[fullName] ?? fullName
}
