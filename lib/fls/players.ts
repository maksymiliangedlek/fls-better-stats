/* eslint-disable @typescript-eslint/no-explicit-any */
import { apolloField, firstNumber, firstString, gameTeamName, imageUrl, isPlayerKey, pitchName } from "./apollo";
import { eventName } from "./events";
import { TEAM_NAME } from "./config";
import { parseGameDateTime } from "./datetime";
import { resolve, type NextDataResponse } from "./resolver";
import type { GameLog, PlayerProfile, PlayerSummary, SeasonStats } from "../types/player";

export interface RawPlayerProfile extends PlayerProfile {}

const ACHIEVEMENT_RE =
  /mvp|sz[oó]st[ck]|kr[oó]l strzel|najlepsz|wyr[oó][zź]n|jedenast|team of|zawodnik sezonu|bramkarz sezonu|mistrz|puchar|medal/i;

function capitalizeAchievement(item: string): string {
  return item.charAt(0).toLocaleUpperCase("pl-PL") + item.slice(1);
}

function parseAchievements(about: unknown): string[] {
  if (typeof about !== "string" || !about.trim()) return [];
  const text = about
    .replace(/<br\s*\/?>/gi, ", ")
    .replace(/<\/p>/gi, ", ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[,\s]+|[,\s]+$/g, "");
  if (!text) return [];
  return text
    .split(/\s*,\s*/)
    .map((item) => item.trim())
    .filter((item) => item.length > 1 && ACHIEVEMENT_RE.test(item))
    .map(capitalizeAchievement);
}

function perGame(value: number, games: number): number {
  return games > 0 ? Math.round((value / games) * 100) / 100 : 0;
}

/** Port of parse_player() in main.py — parses the full (unfiltered) player profile. */
export function parsePlayer(data: NextDataResponse): RawPlayerProfile {
  const apollo = data.pageProps.__APOLLO_STATE__;

  const playerKey = Object.keys(apollo).find(isPlayerKey);
  if (!playerKey) throw new Error("No Player entry in Apollo state");
  const p: any = apollo[playerKey];

  const gamesPlayed = firstNumber(p, "games_played", "gamesPlayed");
  const goalsScored = firstNumber(p, "goals_scored", "goalsScored");
  const assists = firstNumber(p, "assists");
  const competitionPlayers: any[] = apolloField(p, "all_competition_players") ?? [];
  const playerGames: any[] = apolloField(p, "all_player_games") ?? [];

  const summary: PlayerSummary = {
    name: `${p.first_name} ${p.last_name}`,
    dateOfBirth: p.date_of_birth ?? null,
    games: gamesPlayed,
    goals: goalsScored,
    assists,
    mvp: firstNumber(p, "mvp"),
    yellowCards: firstNumber(p, "yellow_cards", "yellowCards"),
    redCards: firstNumber(p, "red_cards", "redCards"),
    avatar: imageUrl(apollo, p.avatar),
    achievements: parseAchievements(p.about),
    goalsPerGame: perGame(goalsScored, gamesPlayed),
    assistsPerGame: perGame(assists, gamesPlayed),
    goalContributions: goalsScored + assists,
  };

  const seasons: SeasonStats[] = competitionPlayers.map((cpRef: any) => {
    const cp = resolve(apollo, cpRef);
    const comp = resolve(apollo, cp.competition);
    return {
      season: comp.name ?? "?",
      team: firstString(cp, "team_name", "teamName") ?? "?",
      games: firstNumber(cp, "games_played", "gamesPlayed"),
      goals: firstNumber(cp, "goals_scored", "goalsScored"),
      assists: firstNumber(cp, "assists"),
      mvp: firstNumber(cp, "mvp"),
      yellowCards: firstNumber(cp, "yellow_cards", "yellowCards"),
      redCards: firstNumber(cp, "red_cards", "redCards"),
    };
  });

  const games: GameLog[] = playerGames.map((gpRef: any) => {
    const gp = resolve(apollo, gpRef);
    const game = resolve(apollo, gp.game);
    const events: string[] = (gp.events ?? []).map((eRef: any) => {
      const ev = resolve(apollo, eRef);
      const et = resolve(apollo, ev.event_type);
      return eventName(et.id ?? "?", ev.name ?? et.name);
    });

    const round = resolve(apollo, game.round);
    const competition = resolve(apollo, round.competition);
    const league = resolve(apollo, competition.league);
    const season = resolve(apollo, competition.season);
    const { date, time } = parseGameDateTime(game.game_date);

    return {
      date,
      time,
      league: league.slug ?? "?",
      season: season.slug ?? "?",
      result: game.result ?? "?",
      home: gameTeamName(apollo, game.home_team),
      away: gameTeamName(apollo, game.away_team),
      pitch: pitchName(apollo, game.pitch),
      events,
      gameId: game.id != null ? String(game.id) : undefined,
    };
  });

  games.sort((a, b) => b.date.localeCompare(a.date));

  const slugFromData = p.slug ?? playerKey.slice(playerKey.indexOf(":") + 1);
  return { slug: slugFromData, summary, seasons, games };
}

/**
 * Restrict a profile to Ogniwo Bielany: keep only Ogniwo seasons and games
 * where Ogniwo played, and recompute career totals from the filtered rows.
 */
export function filterOgniwo(profile: RawPlayerProfile): PlayerProfile {
  const seasons = profile.seasons.filter((s) => s.team === TEAM_NAME);
  const games = profile.games.filter((g) => g.home === TEAM_NAME || g.away === TEAM_NAME);

  const totals = seasons.reduce(
    (acc, s) => {
      acc.games += s.games;
      acc.goals += s.goals;
      acc.assists += s.assists;
      acc.mvp += s.mvp;
      acc.yellowCards += s.yellowCards;
      acc.redCards += s.redCards;
      return acc;
    },
    { games: 0, goals: 0, assists: 0, mvp: 0, yellowCards: 0, redCards: 0 },
  );

  const summary: PlayerSummary = {
    ...profile.summary,
    ...totals,
    achievements: profile.summary.achievements ?? [],
    goalsPerGame: perGame(totals.goals, totals.games),
    assistsPerGame: perGame(totals.assists, totals.games),
    goalContributions: totals.goals + totals.assists,
  };

  return { slug: profile.slug, summary, seasons, games };
}
