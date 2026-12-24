/* eslint-disable @typescript-eslint/no-explicit-any */
import { gameTeamName, imageUrl, isGameKey, pitchName } from "./apollo";
import { CURRENT_LEAGUE, CURRENT_SEASON, TEAM_NAME, TEAM_SLUG } from "./config";
import { parseGameDateTime } from "./datetime";
import type { NextDataResponse } from "./resolver";
import type { TeamData, TeamMatch } from "../types/team";

export function teamPageHasGames(data: NextDataResponse): boolean {
  const apollo = data.pageProps.__APOLLO_STATE__ ?? {};
  return Object.keys(apollo).some(isGameKey);
}

/** Parse the team page: team info + all Game / GamePublic entries in the Apollo cache. */
export function parseTeamData(
  data: NextDataResponse,
  league: string = CURRENT_LEAGUE,
  season: string = CURRENT_SEASON,
): TeamData {
  const apollo = data.pageProps.__APOLLO_STATE__;

  let name = TEAM_NAME;
  let crest: string | null = null;
  let image: string | null = null;
  // The Apollo cache may hold several partial Team entries; merge fields across them.
  for (const [key, value] of Object.entries(apollo)) {
    if (!key.startsWith("Team:") && !key.startsWith("TeamPublic:")) continue;
    const t: any = value;
    if (key.startsWith("Team:") && t.slug && t.slug !== TEAM_SLUG) continue;
    if (key.startsWith("TeamPublic:") && t.name && t.name !== TEAM_NAME) continue;
    if (t.name) name = t.name;
    const crestUrl = imageUrl(apollo, t.crest);
    const imageUrlValue = imageUrl(apollo, t.image);
    if (crestUrl) crest = crestUrl;
    if (imageUrlValue) image = imageUrlValue;
  }

  const matches: TeamMatch[] = [];
  for (const [key, value] of Object.entries(apollo)) {
    if (!isGameKey(key)) continue;
    const game: any = value;
    const home = gameTeamName(apollo, game.home_team);
    const away = gameTeamName(apollo, game.away_team);
    if (home === "?" || away === "?") continue;
    const { date, time } = parseGameDateTime(game.game_date);
    matches.push({
      date,
      time,
      result: game.result ?? "?",
      scoreHome: game.score_home ?? null,
      scoreAway: game.score_away ?? null,
      home,
      away,
      pitch: pitchName(apollo, game.pitch),
      status: game.status ?? "?",
      league,
      season,
      gameId: game.id != null ? String(game.id) : undefined,
    });
  }
  matches.sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""));

  return {
    team: {
      name,
      slug: TEAM_SLUG,
      crest,
      image,
      league,
      season,
    },
    matches,
  };
}
