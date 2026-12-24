/* eslint-disable @typescript-eslint/no-explicit-any */
import { resolve, type ApolloState } from "./resolver";

/** Read a field that FLS may expose plainly or as `name({...args})`. */
export function apolloField(obj: any, name: string): any {
  if (!obj || typeof obj !== "object") return undefined;
  if (obj[name] !== undefined) return obj[name];
  const key = Object.keys(obj).find((k) => k.startsWith(`${name}(`) || k.startsWith(`${name}:`));
  return key ? obj[key] : undefined;
}

export function firstNumber(obj: any, ...keys: string[]): number {
  for (const key of keys) {
    const value = obj?.[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return 0;
}

export function firstString(obj: any, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = obj?.[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return null;
}

export function imageUrl(apollo: ApolloState, refOrObj: any): string | null {
  const image = resolve(apollo, refOrObj);
  return typeof image?.url === "string" ? image.url : null;
}

export function isGameKey(key: string): boolean {
  return key.startsWith("Game:") || key.startsWith("GamePublic:");
}

export function isPlayerKey(key: string): boolean {
  return key.startsWith("Player:") || key.startsWith("PlayerPublic:");
}

/** Team name for a game side, following GameTeam → CompetitionTeam → Team refs. */
export function gameTeamName(apollo: ApolloState, side: any): string {
  const gameTeam = resolve(apollo, side);
  const competitionTeam = resolve(apollo, gameTeam?.competition_team);
  const team = resolve(apollo, competitionTeam?.team);
  const name = typeof team?.name === "string" ? team.name.trim() : "";
  return name || "?";
}

export function pitchName(apollo: ApolloState, pitchRef: any): string {
  const pitch = resolve(apollo, pitchRef);
  const name = typeof pitch?.name === "string" ? pitch.name.trim() : "";
  return name || "?";
}
