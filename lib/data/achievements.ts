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
