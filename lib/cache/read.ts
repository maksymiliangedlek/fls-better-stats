import { mergeAchievements } from "../data/achievements";
import { STALE_AFTER_MS } from "../fls/config";
import { displayEventName } from "../fls/events";
import { allGoals, EMPTY_GOALS_CACHE, type GoalRecord, type GoalsCache } from "../stats/goals";
import { usableMatches } from "../stats/matches";
import type { PlayerProfile } from "../types/player";
import type { TeamData } from "../types/team";
import { getStore } from "./kv";
import { INITIAL_META, KEY_GOALS, KEY_META, KEY_ROSTER, KEY_TEAM, playerKey, type SyncMeta } from "./keys";

function hydratePlayer(profile: PlayerProfile): PlayerProfile {
  return {
    ...profile,
    summary: {
      ...profile.summary,
      achievements: mergeAchievements(profile.slug, profile.summary.achievements),
    },
    games: (profile.games ?? []).map((g) => ({
      ...g,
      events: (g.events ?? []).map(displayEventName),
    })),
  };
}

export async function getMeta(): Promise<SyncMeta> {
  const meta = await getStore().get<SyncMeta>(KEY_META);
  return meta ? { ...INITIAL_META, ...meta } : { ...INITIAL_META };
}

export async function getRoster(): Promise<string[]> {
  return (await getStore().get<string[]>(KEY_ROSTER)) ?? [];
}

export async function getTeamData(): Promise<TeamData | null> {
  const team = await getStore().get<TeamData>(KEY_TEAM);
  if (!team) return null;
  return { ...team, matches: usableMatches(team.matches ?? []) };
}

export async function getPlayer(slug: string): Promise<PlayerProfile | null> {
  const profile = await getStore().get<PlayerProfile>(playerKey(slug));
  return profile ? hydratePlayer(profile) : null;
}

export async function getAllPlayers(): Promise<PlayerProfile[]> {
  const roster = await getRoster();
  if (roster.length === 0) return [];
  const profiles = await getStore().getMany<PlayerProfile>(roster.map(playerKey));
  return profiles.filter((p): p is PlayerProfile => p !== null).map(hydratePlayer);
}

export async function getGoalsCache(): Promise<GoalsCache> {
  return (await getStore().get<GoalsCache>(KEY_GOALS)) ?? { ...EMPTY_GOALS_CACHE, matches: {} };
}

export async function getGoalRecords(): Promise<GoalRecord[]> {
  return allGoals(await getGoalsCache());
}

export function isStale(lastSyncAt: number | null): boolean {
  if (!lastSyncAt) return true;
  return Date.now() - lastSyncAt > STALE_AFTER_MS;
}

export interface Meta {
  fetchedAt: number | null;
  stale: boolean;
}

export async function buildMetaEnvelope(): Promise<Meta> {
  const [meta, team] = await Promise.all([getMeta(), getStore().get<TeamData>(KEY_TEAM)]);
  const brokenMatches = (team?.matches ?? []).some(
    (match) =>
      !match.home ||
      !match.away ||
      match.home === "?" ||
      match.away === "?" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(match.date),
  );
  return {
    fetchedAt: meta.lastSyncAt,
    stale: isStale(meta.lastSyncAt) || brokenMatches,
  };
}
