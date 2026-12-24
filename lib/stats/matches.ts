import { TEAM_NAME } from "../fls/config";
import type { PlayerProfile } from "../types/player";
import type { TeamMatch } from "../types/team";

function matchKey(m: Pick<TeamMatch, "date" | "home" | "away" | "season" | "gameId">): string {
  if (m.gameId) return `id:${m.gameId}`;
  return `${m.date}|${m.home}|${m.away}|${m.season ?? ""}`;
}

/** Drop placeholder rows written when FLS team names or dates failed to resolve. */
export function isCompleteMatch(match: Pick<TeamMatch, "home" | "away" | "date">): boolean {
  return Boolean(
    match.home &&
      match.away &&
      match.home !== "?" &&
      match.away !== "?" &&
      /^\d{4}-\d{2}-\d{2}$/.test(match.date),
  );
}

export function usableMatches(matches: TeamMatch[]): TeamMatch[] {
  return matches.filter(isCompleteMatch);
}

function parseScore(result: string): [number | null, number | null] {
  const parts = result.split("-").map((s) => Number(s.trim()));
  if (parts.length === 2 && parts.every(Number.isFinite)) return [parts[0], parts[1]];
  return [null, null];
}

export type MatchOutcome = "W" | "D" | "L";

export interface MatchScore {
  own: number;
  opp: number;
  outcome: MatchOutcome;
  opponent: string;
}

/** Ogniwo's score, opponent and result. Null when the club is not in the match or the score is missing. */
export function readMatchScore(match: TeamMatch): MatchScore | null {
  const isHome = match.home === TEAM_NAME;
  const isAway = match.away === TEAM_NAME;
  if (!isHome && !isAway) return null;

  let home = match.scoreHome;
  let away = match.scoreAway;
  if (home == null || away == null) {
    const parsed = parseScore(match.result);
    if (parsed[0] == null || parsed[1] == null) return null;
    home = parsed[0];
    away = parsed[1];
  }

  const own = isHome ? home : away;
  const opp = isHome ? away : home;
  return {
    own,
    opp,
    outcome: own > opp ? "W" : own < opp ? "L" : "D",
    opponent: isHome ? match.away : match.home,
  };
}

/** Unique Ogniwo matches reconstructed from cached player game logs. */
export function teamMatchesFromPlayers(players: PlayerProfile[]): TeamMatch[] {
  const byKey = new Map<string, TeamMatch>();
  for (const player of players) {
    for (const game of player.games) {
      if (game.home !== TEAM_NAME && game.away !== TEAM_NAME) continue;
      if (!isCompleteMatch(game)) continue;
      const key = matchKey(game);
      if (byKey.has(key)) continue;
      const [scoreHome, scoreAway] = parseScore(game.result);
      byKey.set(key, {
        date: game.date,
        time: game.time ?? null,
        result: game.result,
        scoreHome,
        scoreAway,
        home: game.home,
        away: game.away,
        pitch: game.pitch,
        status: "played",
        league: game.league,
        season: game.season,
        gameId: game.gameId,
      });
    }
  }
  return Array.from(byKey.values()).sort(
    (a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""),
  );
}

/** Historical matches plus the live current-season page; live wins on duplicates. */
export function mergeTeamMatches(live: TeamMatch[], historical: TeamMatch[]): TeamMatch[] {
  const byKey = new Map<string, TeamMatch>();
  const fallbackKey = (m: TeamMatch) => `${m.date}|${m.home}|${m.away}|${m.season ?? ""}`;

  const remember = (match: TeamMatch, incomingWins: boolean) => {
    if (!isCompleteMatch(match)) return;
    const keys = [matchKey(match), fallbackKey(match)];
    let prev: TeamMatch | undefined;
    for (const key of keys) {
      prev = byKey.get(key);
      if (prev) break;
    }
    const next = prev && incomingWins ? { ...prev, ...match, time: match.time ?? prev.time } : (prev ?? match);
    for (const key of [matchKey(next), fallbackKey(next)]) byKey.set(key, next);
  };

  for (const match of historical) remember(match, false);
  for (const match of live) remember(match, true);

  const unique = new Map<string, TeamMatch>();
  for (const match of byKey.values()) unique.set(fallbackKey(match), match);
  return collapseRenamedOpponents(Array.from(unique.values())).sort(
    (a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""),
  );
}

/**
 * The same game sometimes shows up twice under two names of one opponent
 * (a team renamed mid-season). Same date, kickoff and score means one match;
 * the copy carrying the FLS game id wins.
 */
function collapseRenamedOpponents(matches: TeamMatch[]): TeamMatch[] {
  const kept: TeamMatch[] = [];
  const slotByKickoff = new Map<string, number>();

  for (const match of matches) {
    const [home, away] = parseScore(match.result);
    const scoreHome = match.scoreHome ?? home;
    const scoreAway = match.scoreAway ?? away;
    if (!match.time || scoreHome == null || scoreAway == null) {
      kept.push(match);
      continue;
    }
    const kickoff = `${match.date}|${match.time}|${scoreHome}|${scoreAway}`;
    const slot = slotByKickoff.get(kickoff);
    if (slot == null) {
      slotByKickoff.set(kickoff, kept.length);
      kept.push(match);
    } else if (!kept[slot].gameId && match.gameId) {
      kept[slot] = match;
    }
  }

  return kept;
}

export interface SeasonMatchGroup {
  season: string;
  matches: TeamMatch[];
}

export function groupMatchesBySeason(matches: TeamMatch[]): SeasonMatchGroup[] {
  const groups = new Map<string, TeamMatch[]>();
  for (const match of matches) {
    const season = match.season && match.season !== "?" ? match.season : "inne";
    const list = groups.get(season);
    if (list) list.push(match);
    else groups.set(season, [match]);
  }
  return Array.from(groups.entries())
    .map(([season, list]) => ({
      season,
      matches: [...list].sort(
        (a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""),
      ),
    }))
    .sort((a, b) => (b.matches[0]?.date ?? "").localeCompare(a.matches[0]?.date ?? ""));
}
