/**
 * Club achievements that FLS does not list on the player profile.
 * Merged on read so a later sync cannot wipe them.
 */
export const EXTRA_ACHIEVEMENTS: Record<string, string[]> = {
  "maksymilian-gedlek": [
    "Król asyst Ligi E (Wiosna 2025)",
    "MVP sezonu Ligi C (Wiosna 2026)",
    "Król asyst Ligi C (Wiosna 2026)",
    "W Szóstce sezonu Ligi C (Wiosna 2026)",
    "Zawodnik sezonu Ogniwa (Wiosna 2025)",
    "Zawodnik sezonu Ogniwa (Jesień 2025)",
    "Zawodnik sezonu Ogniwa (Wiosna 2026)",
    "Zawodnik sezonu Ogniwa (Jesień 2026)",
  ],
  "mariusz-bednarczyk": ["Zawodnik sezonu Ogniwa (Jesień 2024)"],
};

export interface AchievementGroup {
  title: string;
  details: string[];
}

const SEASON_SUFFIX = /^(.*?)\s*\(([^)]+)\)\s*$/;
const LEAGUE_RE = /\bligi?\s+([A-Z]\d?)\b/i;
const PREFIX_RE = /^(?:wyróżnienia:\s*)?(?:w\s+)?/i;

const CATEGORIES: { key: string; title: string; test: (text: string) => boolean }[] = [
  { key: "mvp", title: "MVP sezonu", test: (text) => /\bmvp\b/i.test(text) },
  { key: "krol-asyst", title: "Król asyst", test: (text) => /kr[oó]l asyst/i.test(text) },
  { key: "krol-strzelcow", title: "Król strzelców", test: (text) => /kr[oó]l strzel/i.test(text) },
  { key: "ii-szostka", title: "W II Szóstce sezonu", test: (text) => /\bii\s+sz[oó]st/i.test(text) },
  { key: "szostka", title: "W Szóstce sezonu", test: (text) => /sz[oó]st/i.test(text) },
  {
    key: "zawodnik-ogniwa",
    title: "Zawodnik sezonu Ogniwa",
    test: (text) => /zawodnik sezonu ogniwa/i.test(text),
  },
  { key: "zawodnik-sezonu", title: "Zawodnik sezonu", test: (text) => /zawodnik sezonu/i.test(text) },
  { key: "bramkarz-sezonu", title: "Bramkarz sezonu", test: (text) => /bramkarz sezonu/i.test(text) },
];

function normalizeTitle(title: string): string {
  const cleaned = title.replace(PREFIX_RE, "").trim();
  if (!cleaned) return title.trim();
  return cleaned.charAt(0).toLocaleUpperCase("pl-PL") + cleaned.slice(1);
}

function leagueLabel(title: string): string | null {
  const match = LEAGUE_RE.exec(title);
  return match ? `Liga ${match[1].toLocaleUpperCase("pl-PL")}` : null;
}

function detailLabel(league: string | null, season: string | null): string | null {
  if (league && season) return `${league} ${season}`;
  return league ?? season;
}

function parseAchievement(item: string): { key: string; title: string; detail: string | null } {
  const match = SEASON_SUFFIX.exec(item);
  const rawTitle = match ? match[1].trim() : item;
  const season = match ? match[2].trim() : null;
  const category = CATEGORIES.find((entry) => entry.test(rawTitle));
  if (category) {
    return {
      key: category.key,
      title: category.title,
      detail: detailLabel(leagueLabel(rawTitle), season),
    };
  }
  const title = normalizeTitle(rawTitle);
  return {
    key: title.toLocaleLowerCase("pl-PL"),
    title,
    detail: season,
  };
}

/** Collapse the same award type across leagues and seasons. */
export function groupAchievements(items: string[]): AchievementGroup[] {
  const groups: AchievementGroup[] = [];
  const index = new Map<string, AchievementGroup>();

  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const parsed = parseAchievement(trimmed);
    const existing = index.get(parsed.key);
    if (existing) {
      if (parsed.detail && !existing.details.includes(parsed.detail)) existing.details.push(parsed.detail);
      continue;
    }
    const group = { title: parsed.title, details: parsed.detail ? [parsed.detail] : [] };
    index.set(parsed.key, group);
    groups.push(group);
  }

  return groups;
}

export function mergeAchievements(slug: string, fromFls: string[] | undefined): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const item of [...(fromFls ?? []), ...(EXTRA_ACHIEVEMENTS[slug] ?? [])]) {
    const key = item.trim().toLocaleLowerCase("pl-PL");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}
