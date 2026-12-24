import { TEAM_NAME } from "../fls/config";
import { ageFrom, formatDate, formatSeasonSlug } from "../client/format";
import type { PlayerProfile } from "../types/player";
import type { TeamMatch } from "../types/team";
import type { GoalRecord } from "./goals";
import { readMatchScore } from "./matches";

export interface Fact {
  id: string;
  category: string;
  /** Big Anton figure shown next to the sentence: a number, score or minute. */
  value: string;
  text: string;
  href?: string;
}

const TEAM = "Drużyna";
const MATCH = "Mecze";
const CALENDAR = "Kiedy i gdzie";
const PLAYER = "Zawodnicy";
const LOCKER = "Szatnia";

/** Team names in the genitive, for "z Karpatami", "przeciwko Wiśle". Unknown names stay as they are. */
const OPPONENT_GENITIVE: Record<string, string> = {
  "Karpaty Kraków": "Karpatami Kraków",
  "Socios Wisła": "Socios Wisłą",
  "Okręgowa Rada Adwokacka": "Okręgową Radą Adwokacką",
  "Krakoska Piłka": "Krakoską Piłką",
  "Krakoska Piłka B": "Krakoską Piłką B",
  "Stara Gwardia": "Starą Gwardią",
  "Rajska Szkoła All Stars": "Rajską Szkołą All Stars",
  "Prokocimska Tikitaka": "Prokocimską Tikitaką",
};

const WEEKDAYS = ["w niedzielę", "w poniedziałek", "we wtorek", "w środę", "w czwartek", "w piątek", "w sobotę"];
const MONTHS_IN = [
  "w styczniu",
  "w lutym",
  "w marcu",
  "w kwietniu",
  "w maju",
  "w czerwcu",
  "w lipcu",
  "w sierpniu",
  "we wrześniu",
  "w październiku",
  "w listopadzie",
  "w grudniu",
];

/** Polish plural: 1 gol, 2 gole, 5 goli, 22 gole, 12 goli. */
function plural(n: number, one: string, few: string, many: string): string {
  const tens = n % 100;
  const units = n % 10;
  if (n === 1) return one;
  if (units >= 2 && units <= 4 && (tens < 12 || tens > 14)) return few;
  return many;
}

const goalsWord = (n: number) => plural(n, "gol", "gole", "goli");
const matchesWord = (n: number) => plural(n, "mecz", "mecze", "meczów");
const assistsWord = (n: number) => plural(n, "asysta", "asysty", "asyst");
const winsWord = (n: number) => plural(n, "wygrana", "wygrane", "wygranych");
const minutesWord = (n: number) => plural(n, "minuta", "minuty", "minut");
const seasonsWord = (n: number) => plural(n, "sezon", "sezony", "sezonów");
const cardsWord = (n: number) => plural(n, "kartka", "kartki", "kartek");
const yearsWord = (n: number) => plural(n, "rok", "lata", "lat");

/** "1 wygrana", "3 wygrane", "11 wygranych" */
const wins = (n: number) => `${n} ${winsWord(n)}`;
/** "1 wygraną", "3 wygrane", "11 wygranych" — after "z" or "tylko". */
const winsAcc = (n: number) => `${n} ${plural(n, "wygraną", "wygrane", "wygranych")}`;

function decimal(n: number): string {
  return n.toFixed(1).replace(".", ",");
}

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

function maxBy<T>(items: T[], score: (item: T) => number): T | null {
  let best: T | null = null;
  for (const item of items) {
    if (best === null || score(item) > score(best)) best = item;
  }
  return best;
}

function minBy<T>(items: T[], score: (item: T) => number): T | null {
  return maxBy(items, (item) => -score(item));
}

function countBy<T>(items: T[], key: (item: T) => string | null | undefined): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (k == null || k === "") continue;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

function topEntry(counts: Map<string, number>): [string, number] | null {
  return maxBy([...counts.entries()], ([, n]) => n);
}

function groupBy<T>(items: T[], key: (item: T) => string | null | undefined): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (k == null || k === "") continue;
    const list = groups.get(k);
    if (list) list.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

interface PlayedMatch {
  date: string;
  time: string | null;
  season: string;
  league: string;
  pitch: string;
  opponent: string;
  own: number;
  opp: number;
  outcome: "W" | "D" | "L";
  gameId?: string;
}

interface PlayerGame {
  date: string;
  opponent: string;
  own: number;
  opp: number;
  outcome: "W" | "D" | "L";
  goals: number;
  assists: number;
  conceded: number;
}

interface PlayerLine {
  slug: string;
  name: string;
  first: string;
  surname: string;
  dob: string | null;
  games: PlayerGame[];
  goals: number;
  assists: number;
  mvp: number;
  yellow: number;
  red: number;
  wins: number;
}

function countEvent(events: string[], name: string): number {
  return events.filter((event) => event === name).length;
}

function toPlayed(matches: TeamMatch[]): PlayedMatch[] {
  const played: PlayedMatch[] = [];
  for (const match of matches) {
    const score = readMatchScore(match);
    if (!score) continue;
    played.push({
      date: match.date,
      time: match.time ?? null,
      season: match.season ?? "",
      league: match.league ?? "",
      pitch: match.pitch ?? "",
      opponent: score.opponent,
      own: score.own,
      opp: score.opp,
      outcome: score.outcome,
      gameId: match.gameId,
    });
  }
  return played.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
}

function toPlayerLine(profile: PlayerProfile): PlayerLine {
  const games: PlayerGame[] = [];
  for (const game of profile.games) {
    const isHome = game.home === TEAM_NAME;
    if (!isHome && game.away !== TEAM_NAME) continue;
    const [home, away] = game.result.split("-").map((part) => Number(part.trim()));
    if (!Number.isFinite(home) || !Number.isFinite(away)) continue;
    const own = isHome ? home : away;
    const opp = isHome ? away : home;
    games.push({
      date: game.date,
      opponent: isHome ? game.away : game.home,
      own,
      opp,
      outcome: own > opp ? "W" : own < opp ? "L" : "D",
      goals: countEvent(game.events, "Gol"),
      assists: countEvent(game.events, "Asysta"),
      conceded: countEvent(game.events, "Puszczona bramka"),
    });
  }
  games.sort((a, b) => a.date.localeCompare(b.date));
  const name = profile.summary.name;
  const parts = name.split(" ");
  return {
    slug: profile.slug,
    name,
    first: parts[0],
    surname: parts[parts.length - 1],
    dob: profile.summary.dateOfBirth,
    games,
    goals: profile.summary.goals,
    assists: profile.summary.assists,
    mvp: profile.summary.mvp,
    yellow: profile.summary.yellowCards,
    red: profile.summary.redCards,
    wins: games.filter((game) => game.outcome === "W").length,
  };
}

/** Longest run of matches satisfying the test, with the dates it started and ended. */
function longestRun<T extends { date: string }>(
  items: T[],
  test: (item: T) => boolean,
): { length: number; from: string; to: string } {
  let best = { length: 0, from: "", to: "" };
  let length = 0;
  let from = "";
  for (const item of items) {
    if (test(item)) {
      if (length === 0) from = item.date;
      length += 1;
      if (length > best.length) best = { length, from, to: item.date };
    } else {
      length = 0;
    }
  }
  return best;
}

function leagueLetter(league: string): string | null {
  const match = /liga-([a-z]\d?)/i.exec(league);
  return match ? match[1].toUpperCase() : null;
}

function score(match: { own: number; opp: number }): string {
  return `${match.own}:${match.opp}`;
}

/** "Karpatami Kraków" when we know the form, otherwise the plain name. */
function opponent(name: string): string {
  return OPPONENT_GENITIVE[name] ?? name;
}

/** "Jesień 2022" — formatSeasonSlug leaves the season word lowercase and unaccented. */
function seasonName(slug: string): string {
  return formatSeasonSlug(slug).replace(/^Jesien/, "Jesień");
}

function cap(text: string): string {
  return text.charAt(0).toLocaleUpperCase("pl-PL") + text.slice(1);
}

class FactList {
  readonly items: Fact[] = [];

  add(id: string, category: string, value: string | number, text: string, href?: string) {
    this.items.push({ id, category, value: String(value), text, href });
  }
}

function teamFacts(list: FactList, played: PlayedMatch[], goals: GoalRecord[]) {
  if (played.length === 0) return;
  const n = played.length;
  const winsCount = played.filter((m) => m.outcome === "W").length;
  const draws = played.filter((m) => m.outcome === "D").length;
  const goalsFor = played.reduce((sum, m) => sum + m.own, 0);
  const goalsAgainst = played.reduce((sum, m) => sum + m.opp, 0);

  // League path, season by season.
  const seasons = [...groupBy(played, (m) => m.season).entries()]
    .map(([season, ms]) => ({
      season,
      first: ms[0].date,
      league: leagueLetter(ms.find((m) => m.league)?.league ?? ""),
      goals: ms.reduce((sum, m) => sum + m.own, 0),
      conceded: ms.reduce((sum, m) => sum + m.opp, 0),
      wins: ms.filter((m) => m.outcome === "W").length,
      n: ms.length,
    }))
    .sort((a, b) => a.first.localeCompare(b.first));
  const climb: string[] = [];
  for (const s of seasons) if (s.league && climb[climb.length - 1] !== s.league) climb.push(s.league);
  if (climb.length >= 3) {
    const dip = climb.findIndex((letter, i) => i > 0 && letter > climb[i - 1]);
    list.add(
      "league-path",
      TEAM,
      climb[climb.length - 1],
      dip > 0
        ? `Droga przez ligi: ${climb.join(", ")}. Po drodze był zjazd do ${climb[dip]}, ale od tamtej pory tylko w górę.`
        : `Droga przez ligi: ${climb.join(", ")}.`,
    );
  }

  const winRun = longestRun(played, (m) => m.outcome === "W");
  if (winRun.length >= 3) {
    list.add(
      "win-streak",
      TEAM,
      winRun.length,
      `${winRun.length} ${plural(winRun.length, "zwycięstwo", "zwycięstwa", "zwycięstw")} z rzędu, od ${formatDate(winRun.from)} do ${formatDate(winRun.to)}. Nikt wtedy nie chciał na nas trafić.`,
    );
  }

  const unbeaten = longestRun(played, (m) => m.outcome !== "L");
  if (unbeaten.length > winRun.length) {
    list.add(
      "unbeaten-streak",
      TEAM,
      unbeaten.length,
      `${unbeaten.length} ${matchesWord(unbeaten.length)} bez porażki, od ${formatDate(unbeaten.from)} do ${formatDate(unbeaten.to)}.`,
    );
  }

  const scoring = longestRun(played, (m) => m.own > 0);
  if (scoring.length >= 5) {
    list.add(
      "scoring-streak",
      TEAM,
      scoring.length,
      `${scoring.length} ${matchesWord(scoring.length)} z rzędu strzeliliśmy co najmniej jednego gola. Seria urwała się ${formatDate(scoring.to)}.`,
    );
  }

  const noDraw = longestRun(played, (m) => m.outcome !== "D");
  if (noDraw.length >= 10 && draws > 0) {
    list.add(
      "no-draw-streak",
      TEAM,
      noDraw.length,
      `${noDraw.length} ${matchesWord(noDraw.length)} z rzędu bez remisu. Albo tarcza, albo na tarczy, półśrodków nie uznajemy.`,
    );
  }

  const first = seasons[0];
  if (first && seasons.length > 1 && first.conceded > first.goals) {
    list.add(
      "debut-season",
      TEAM,
      first.conceded,
      `Tyle bramek straciliśmy w debiutanckim sezonie (${seasonName(first.season)}). ${first.goals} strzelonych, ${wins(first.wins)}. Charakter trzeba było zbudować.`,
    );
  }

  const bestSeason = maxBy(seasons, (s) => s.goals / s.n);
  if (bestSeason && bestSeason.n >= 5) {
    list.add(
      "best-scoring-season",
      TEAM,
      decimal(bestSeason.goals / bestSeason.n),
      `Gola na mecz w sezonie ${seasonName(bestSeason.season)}. ${bestSeason.goals} ${plural(bestSeason.goals, "bramka", "bramki", "bramek")} w ${bestSeason.n} spotkaniach i ${wins(bestSeason.wins)}.`,
    );
  }

  const blowouts = played.filter((m) => m.own >= 10).length;
  if (blowouts > 0) {
    list.add(
      "blowouts",
      TEAM,
      blowouts,
      `${blowouts} ${plural(blowouts, "raz", "razy", "razy")} strzeliliśmy rywalom co najmniej 10 goli w jednym meczu. Bramkarze przeciwników do dziś mają koszmary.`,
    );
  }

  const cleanSheets = played.filter((m) => m.opp === 0).length;
  list.add(
    "clean-sheets",
    TEAM,
    cleanSheets,
    `${cleanSheets} ${matchesWord(cleanSheets)} na zero z tyłu w ${n} spotkaniach. Resztę wieczorów bramkarze wspominają mniej chętnie.`,
  );

  const oneGoal = played.filter((m) => Math.abs(m.own - m.opp) === 1);
  if (oneGoal.length > 0) {
    const won = oneGoal.filter((m) => m.outcome === "W").length;
    list.add(
      "one-goal-games",
      TEAM,
      oneGoal.length,
      `${oneGoal.length} ${matchesWord(oneGoal.length)} rozstrzygnął jeden gol: ${wins(won)} i ${oneGoal.length - won} ${plural(oneGoal.length - won, "porażka", "porażki", "porażek")}.`,
    );
  }

  const scorelines = topEntry(countBy(played, (m) => score(m)));
  if (scorelines && scorelines[1] >= 3) {
    const [line, count] = scorelines;
    const [own, opp] = line.split(":").map(Number);
    const verdict = own > opp ? "wygrywamy" : own < opp ? "przegrywamy" : "remisujemy";
    list.add(
      "common-score",
      TEAM,
      line,
      `Najczęstszy wynik w historii klubu, padł ${count} razy. Kiedy pada ${line}, zwykle ${verdict}.`,
    );
  }

  list.add(
    "goal-traffic",
    TEAM,
    decimal((goalsFor + goalsAgainst) / n),
    `Tyle goli pada średnio w jednym naszym meczu, licząc obie strony. ${goalsFor} naszych, ${goalsAgainst} rywali, ${wins(winsCount)} na koncie.`,
  );

  if (goals.length > 0) {
    const scorers = countBy(
      goals.filter((g) => !g.ownGoal),
      (g) => g.scorer,
    );
    list.add(
      "scorers-count",
      TEAM,
      scorers.size,
      `Zawodników wpisało się na listę strzelców. Reszta twierdzi, że gra dla drużyny.`,
    );
  }
}

function matchFacts(list: FactList, played: PlayedMatch[], goals: GoalRecord[], names: Map<string, string>) {
  if (played.length === 0) return;

  const biggestWin = maxBy(
    played.filter((m) => m.outcome === "W"),
    (m) => m.own - m.opp,
  );
  if (biggestWin) {
    list.add(
      "biggest-win",
      MATCH,
      score(biggestWin),
      `Najwyższe zwycięstwo w historii: z ${opponent(biggestWin.opponent)}, ${formatDate(biggestWin.date)}.`,
    );
  }

  const biggestLoss = maxBy(
    played.filter((m) => m.outcome === "L"),
    (m) => m.opp - m.own,
  );
  if (biggestLoss) {
    list.add(
      "biggest-loss",
      MATCH,
      score(biggestLoss),
      `Najwyższa porażka: z ${opponent(biggestLoss.opponent)}, ${formatDate(biggestLoss.date)}. Tego dnia lepiej było zostać w domu.`,
    );
  }

  const wildest = maxBy(played, (m) => m.own + m.opp);
  if (wildest && wildest.own + wildest.opp >= 10) {
    list.add(
      "wildest-game",
      MATCH,
      wildest.own + wildest.opp,
      `Goli padło w jednym meczu: ${score(wildest)} z ${opponent(wildest.opponent)}, ${formatDate(wildest.date)}. Bramkarze obu drużyn długo tego nie zapomną.`,
    );
  }

  // Revenge: the heaviest defeat that was later repaid with a big win over the same team.
  for (const loss of [...played].filter((m) => m.outcome === "L").sort((a, b) => b.opp - b.own - (a.opp - a.own))) {
    const revenge = played.find((m) => m.opponent === loss.opponent && m.date > loss.date && m.own - m.opp >= 5);
    if (revenge) {
      list.add(
        "revenge",
        MATCH,
        score(revenge),
        `Rewanż z ${opponent(revenge.opponent)}. ${formatDate(loss.date)} przegraliśmy ${score(loss)}, ${formatDate(revenge.date)} oddaliśmy z nawiązką.`,
      );
      break;
    }
  }

  const byOpponent = [...groupBy(played, (m) => m.opponent).entries()];
  const frequent = maxBy(byOpponent, ([, ms]) => ms.length);
  if (frequent && frequent[1].length >= 3) {
    const [name, ms] = frequent;
    const w = ms.filter((m) => m.outcome === "W").length;
    list.add(
      "frequent-opponent",
      MATCH,
      ms.length,
      `${cap(matchesWord(ms.length))} z ${opponent(name)}, naszym najczęstszym rywalem. Bilans: ${wins(w)} z ${ms.length}.`,
    );
  }

  const bogey = minBy(
    byOpponent.filter(([, ms]) => ms.length >= 3),
    ([, ms]) => ms.filter((m) => m.outcome === "W").length / ms.length,
  );
  if (bogey && bogey[0] !== frequent?.[0]) {
    const [name, ms] = bogey;
    const w = ms.filter((m) => m.outcome === "W").length;
    list.add(
      "bogey-opponent",
      MATCH,
      `${w}/${ms.length}`,
      w === 0
        ? `Tyle wygranych mamy z ${opponent(name)} w ${ms.length} meczach. Kiedyś w końcu pęknie.`
        : `Tyle wygranych mamy z ${opponent(name)} w ${ms.length} meczach. Ten rywal wyraźnie nam nie leży.`,
    );
  }

  const favourite = maxBy(
    byOpponent.filter(([name, ms]) => ms.length >= 3 && name !== frequent?.[0]),
    ([, ms]) => ms.filter((m) => m.outcome === "W").length / ms.length,
  );
  if (favourite) {
    const [name, ms] = favourite;
    const w = ms.filter((m) => m.outcome === "W").length;
    list.add(
      "favourite-opponent",
      MATCH,
      `${w}/${ms.length}`,
      `${cap(wins(w))} w ${ms.length} meczach z ${opponent(name)}. Z nimi gra się najprzyjemniej.`,
    );
  }

  const braveLoss = maxBy(
    played.filter((m) => m.outcome === "L"),
    (m) => m.own,
  );
  if (braveLoss && braveLoss.own >= 5) {
    list.add(
      "brave-loss",
      MATCH,
      score(braveLoss),
      `${braveLoss.own} ${goalsWord(braveLoss.own)} z ${opponent(braveLoss.opponent)} i ani jednego punktu. ${formatDate(braveLoss.date)} strzelaliśmy dużo, rywale jeszcze więcej.`,
    );
  }

  const goalless = played.filter((m) => m.own === 0 && m.opp === 0);
  if (goalless.length === 1) {
    list.add(
      "goalless",
      MATCH,
      "0:0",
      `Jedyny bezbramkowy mecz w historii klubu: z ${opponent(goalless[0].opponent)}, ${formatDate(goalless[0].date)}. Bramkarze w końcu mogli odpocząć.`,
    );
  } else if (goalless.length > 1) {
    list.add("goalless", MATCH, goalless.length, `Bezbramkowe remisy w całej historii klubu. Bramki zostawiamy innym.`);
  }

  if (goals.length > 0) {
    const byGame = groupBy(
      goals.filter((g) => !g.ownGoal && g.scorer),
      (g) => g.gameId,
    );
    const diverse = maxBy([...byGame.values()], (gs) => new Set(gs.map((g) => g.scorer)).size);
    if (diverse) {
      const count = new Set(diverse.map((g) => g.scorer)).size;
      if (count >= 4) {
        list.add(
          "many-scorers",
          MATCH,
          count,
          `Różnych strzelców w jednym meczu: z ${opponent(diverse[0].opponent)}, ${formatDate(diverse[0].date)}. Tego dnia każdy chciał się wpisać na listę.`,
        );
      }
    }

    const hatTricks = [...byGame.values()].flatMap((gs) =>
      [...groupBy(gs, (g) => g.scorer).values()].filter((mine) => mine.length >= 3),
    );
    if (hatTricks.length > 0) {
      const best = topEntry(countBy(hatTricks, (gs) => gs[0].scorer));
      const name = best ? names.get(best[0]) : null;
      list.add(
        "hat-tricks",
        MATCH,
        hatTricks.length,
        `Hattricków w historii klubu, czyli meczów z co najmniej trzema golami jednego zawodnika.${name && best ? ` Najczęściej: ${name}, ${best[1]} razy.` : ""}`,
      );
    }
  }
}

function calendarFacts(list: FactList, played: PlayedMatch[], goals: GoalRecord[]) {
  if (played.length === 0) return;

  const weekday = (m: PlayedMatch) => String(new Date(`${m.date}T12:00:00Z`).getUTCDay());
  const byDay = [...groupBy(played, weekday).entries()].filter(([, ms]) => ms.length >= 5);
  const rate = (ms: PlayedMatch[]) => ms.filter((m) => m.outcome === "W").length / ms.length;
  const bestDay = maxBy(byDay, ([, ms]) => rate(ms));
  const worstDay = minBy(byDay, ([, ms]) => rate(ms));
  if (bestDay) {
    const [day, ms] = bestDay;
    const w = ms.filter((m) => m.outcome === "W").length;
    list.add(
      "best-weekday",
      CALENDAR,
      `${pct(w, ms.length)}%`,
      `Meczów wygrywamy, gdy gramy ${WEEKDAYS[Number(day)]}: ${w} z ${ms.length}. To nasz dzień.`,
    );
  }
  if (worstDay && worstDay[0] !== bestDay?.[0]) {
    const [day, ms] = worstDay;
    const w = ms.filter((m) => m.outcome === "W").length;
    list.add(
      "worst-weekday",
      CALENDAR,
      `${w}/${ms.length}`,
      `Tyle wygranych mamy, gdy gramy ${WEEKDAYS[Number(day)]}. Może po prostu przełóżmy te mecze.`,
    );
  }

  const byMonth = [...groupBy(played, (m) => String(Number(m.date.slice(5, 7)) - 1)).entries()].filter(
    ([, ms]) => ms.length >= 8,
  );
  const bestMonth = maxBy(byMonth, ([, ms]) => rate(ms));
  const worstMonth = minBy(byMonth, ([, ms]) => rate(ms));
  if (bestMonth) {
    const [month, ms] = bestMonth;
    const w = ms.filter((m) => m.outcome === "W").length;
    list.add("best-month", CALENDAR, `${pct(w, ms.length)}%`, `Meczów wygrywamy ${MONTHS_IN[Number(month)]}: ${w} z ${ms.length}.`);
  }
  if (worstMonth && worstMonth[0] !== bestMonth?.[0]) {
    const [month, ms] = worstMonth;
    const w = ms.filter((m) => m.outcome === "W").length;
    list.add(
      "worst-month",
      CALENDAR,
      `${w}/${ms.length}`,
      `Tyle wygranych mamy ${MONTHS_IN[Number(month)]}, w ${ms.length} meczach. Początek sezonu bywa bolesny.`,
    );
  }

  const late = played.filter((m) => m.time && m.time >= "22:00");
  if (late.length === 1) {
    const m = late[0];
    list.add(
      "late-kickoff",
      CALENDAR,
      m.time ?? "",
      `Jedyny mecz z pierwszym gwizdkiem o tej porze lub później: ${score(m)} z ${opponent(m.opponent)}. Nocne granie nam nie służy.`,
    );
  }

  const byPitch = [...groupBy(played, (m) => m.pitch).entries()].filter(([, ms]) => ms.length >= 5);
  const lucky = maxBy(byPitch, ([, ms]) => rate(ms));
  if (lucky) {
    const [pitch, ms] = lucky;
    const w = ms.filter((m) => m.outcome === "W").length;
    list.add("lucky-pitch", CALENDAR, `${pct(w, ms.length)}%`, `Meczów wygrywamy na obiekcie ${pitch}: ${wins(w)} w ${ms.length} spotkaniach.`);
  }
  const leaky = maxBy(byPitch, ([, ms]) => ms.reduce((sum, m) => sum + m.opp - m.own, 0));
  if (leaky && leaky[0] !== lucky?.[0]) {
    const [pitch, ms] = leaky;
    const gf = ms.reduce((sum, m) => sum + m.own, 0);
    const ga = ms.reduce((sum, m) => sum + m.opp, 0);
    if (ga > gf) {
      list.add("leaky-pitch", CALENDAR, `${gf}:${ga}`, `Bramki dla nas i dla rywali na obiekcie ${pitch}, w ${ms.length} meczach. Tamta murawa nas nie lubi.`);
    }
  }

  const timed = goals.filter((g) => g.time != null && !g.ownGoal);
  if (timed.length >= 20) {
    const lateGoals = timed.filter((g) => (g.time ?? 0) > 40).length;
    list.add(
      "late-goals",
      CALENDAR,
      `${pct(lateGoals, timed.length)}%`,
      `Naszych goli pada po 40. minucie. Końcówki to nasz czas, rywale wtedy już myślą o prysznicu.`,
    );
    const minute = topEntry(countBy(timed, (g) => String(g.time)));
    if (minute) {
      list.add(
        "best-minute",
        CALENDAR,
        `${minute[0]}'`,
        `${minute[1]} ${goalsWord(minute[1])} padło w tej minucie meczu, najwięcej ze wszystkich.`,
      );
    }
  }
}

function profile(slug: string): string {
  return `/players/${slug}`;
}

/** Facts for one player; returns true when at least one was added. */
function starFacts(list: FactList, p: PlayerLine, goals: GoalRecord[], lines: Map<string, PlayerLine>): boolean {
  const before = list.items.length;
  const href = profile(p.slug);
  const mine = goals.filter((g) => g.scorer === p.slug && !g.ownGoal);
  const games = p.games.length;

  const add = (id: string, value: string | number, text: string) => list.add(`${p.slug}-${id}`, PLAYER, value, text, href);

  const openers = mine.filter((g) => g.time != null && g.time <= 1).length;
  if (openers >= 3) {
    add("openers", openers, `${p.name} tyle razy trafił już w 1. minucie. Niektórzy jeszcze wiążą buty, a on już się cieszy.`);
  }

  const bestGame = maxBy(p.games, (g) => g.goals);
  if (bestGame && bestGame.goals >= 4) {
    add(
      "best-game",
      bestGame.goals,
      `${cap(goalsWord(bestGame.goals))} w jednym meczu: tyle strzelił ${p.name} (${score(bestGame)} z ${opponent(bestGame.opponent)}, ${formatDate(bestGame.date)}).`,
    );
  }

  if (games >= 10 && (p.goals + p.assists) / games >= 1.5) {
    add(
      "per-game",
      decimal((p.goals + p.assists) / games),
      `Gola lub asysty na mecz ma ${p.name}: ${p.goals} ${goalsWord(p.goals)} i ${p.assists} ${assistsWord(p.assists)} w ${games} spotkaniach.`,
    );
  }

  const gaRun = longestRun(p.games, (g) => g.goals + g.assists > 0);
  if (gaRun.length >= 10) {
    add("ga-streak", gaRun.length, `${p.name}: tyle meczów z rzędu z golem lub asystą, do ${formatDate(gaRun.to)}. Maszyna.`);
  }

  const goalRun = longestRun(p.games, (g) => g.goals > 0);
  if (goalRun.length >= 5) {
    add("goal-streak", goalRun.length, `${p.name} trafiał w tylu meczach z rzędu. Bramkarze ligi znali go wtedy z imienia.`);
  }

  const braces = p.games.filter((g) => g.goals >= 3).length;
  if (braces >= 3) {
    add("hat-tricks", braces, `${p.name}: tyle meczów z co najmniej trzema golami na koncie.`);
  }

  const winners = mine.filter((g) => g.winning).length;
  if (winners >= 5 && p.mvp >= 5) {
    add("winner-mvp", winners, `${p.name}: tyle zwycięskich goli, a do tego ${p.mvp} razy MVP meczu.`);
  }

  if (games >= 30 && p.yellow === 0 && p.red === 0) {
    add("clean-record", games, `${p.name} rozegrał tyle meczów bez jednej kartki. Gra ostro, ale w przepisach.`);
  }

  const opponents = new Set(mine.map((g) => g.opponent)).size;
  if (opponents >= 20) {
    add("opponents", opponents, `Różnym rywalom strzelił ${p.name}. Mało kto w tej lidze może czuć się bezpiecznie.`);
  }

  const late = mine.filter((g) => (g.time ?? 0) >= 36).length;
  if (late >= 20) {
    add("late", late, `${p.name}: tyle goli od 36. minuty. Im bliżej końca, tym groźniej.`);
  }

  const lastGasp = maxBy(
    mine.filter((g) => g.winning),
    (g) => g.time ?? 0,
  );
  if (lastGasp && (lastGasp.time ?? 0) >= 50) {
    add(
      "last-gasp",
      `${lastGasp.time}'`,
      `${p.name} strzelił zwycięskiego gola w ${lastGasp.time}. minucie z ${opponent(lastGasp.opponent)}, ${formatDate(lastGasp.date)}. Później się już nie da.`,
    );
  }

  const bestAssists = maxBy(p.games, (g) => g.assists);
  if (bestAssists && bestAssists.assists >= 4) {
    add(
      "best-assists",
      bestAssists.assists,
      `${cap(assistsWord(bestAssists.assists))} w jednym meczu: ${p.name}, ${score(bestAssists)} z ${opponent(bestAssists.opponent)}, ${formatDate(bestAssists.date)}.`,
    );
  }

  if (p.goals >= 20 && Math.abs(p.goals - p.assists) <= 2) {
    add("balanced", `${p.goals}/${p.assists}`, `${p.name}: gole i asysty. Sam strzela prawie tyle, ile wykańcza po podaniach innych.`);
  }

  const scoredIn = p.games.filter((g) => g.goals > 0);
  if (scoredIn.length >= 15 && scoredIn.filter((g) => g.outcome === "W").length / scoredIn.length >= 0.7) {
    const won = scoredIn.filter((g) => g.outcome === "W").length;
    add("when-scores", `${won}/${scoredIn.length}`, `Gdy ${p.name} trafia do siatki, zwykle wygrywamy: ${wins(won)} w ${scoredIn.length} takich meczach.`);
  }

  const keeperGames = p.games.filter((g) => g.conceded > 0).length;
  if (keeperGames >= 3 && p.goals >= 5) {
    add("two-jobs", p.goals, `${p.name}: tyle goli, a do tego w ${keeperGames} meczach zapisywano mu puszczone bramki. Gra z przodu i łapie z tyłu.`);
  }

  if (keeperGames >= 10 && p.goals >= 1) {
    add("keeper-goal", p.goals, `${p.name} bronił w ${keeperGames} meczach, a i tak ma na koncie ${p.goals} ${goalsWord(p.goals)}. Bramkarz z licencją na strzelanie.`);
  }

  if (keeperGames >= 10 && p.goals === 0 && p.mvp >= 3) {
    add("keeper-mvp", p.mvp, `${p.name} tyle razy był MVP meczu, bez gola i asysty. Bramkarz, który wygrywa mecze rękami.`);
  }

  if (games >= 10 && p.wins / games >= 0.7) {
    add("lucky-charm", `${pct(p.wins, games)}%`, `Meczów wygrywamy, gdy gra ${p.name}: ${p.wins} z ${games}. Może powinien grać zawsze.`);
  }

  if (games === 1) {
    const g = p.games[0];
    if (g.goals > 0 && g.assists > 0) {
      add("one-game-hero", g.goals + g.assists, `${p.name} zagrał jeden mecz i zdążył strzelić gola oraz zaliczyć asystę (${score(g)} z ${g.opponent}). Przyszedł, zrobił swoje i zniknął.`);
    } else if (g.goals > 0) {
      add("one-game-goal", g.goals, `${p.name} zagrał jeden mecz i od razu strzelił. Skuteczność stuprocentowa.`);
    }
  }

  if (games >= 2 && games <= 5 && p.goals === 1 && p.assists <= 1 && p.mvp >= 1) {
    add("one-goal-mvp", p.mvp, `${p.name}: ${games} ${matchesWord(games)}, jeden gol i od razu MVP. Wszedł, trafił, zgarnął nagrodę.`);
  }

  if (p.dob) {
    const age = ageFrom(p.dob);
    if (age != null && age >= 45 && games > 0 && p.wins === games) {
      add("veteran", p.wins, `${p.name}, rocznik ${p.dob.slice(0, 4)}: ${games} ${matchesWord(games)} i komplet zwycięstw, do tego ${p.goals} ${goalsWord(p.goals)} i ${p.assists} ${assistsWord(p.assists)}.`);
    }
  }

  // Head-to-head jab, only while the numbers still support it.
  if (p.slug === "bartlomiej-sobanski" && games > 0 && p.goals === 0 && p.assists === 0) {
    const teamGoals = p.games.reduce((sum, g) => sum + g.own, 0);
    const cards = p.yellow + p.red;
    add(
      "sobanski-zero",
      0,
      `Z Bartkiem Sobańskim na boisku Ogniwo strzeliło ${teamGoals} ${goalsWord(teamGoals)}. Jego udział: zero goli, zero asyst. ${
        cards === 0 ? "Kartek też zero, więc nawet sędzia go nie zauważył." : `Za to ${cards} ${cardsWord(cards)} już się uzbierało.`
      }`,
    );
    const stefan = lines.get("stefan-zyczkowski");
    if (stefan && stefan.goals > p.goals && stefan.dob) {
      add(
        "sobanski-stefan",
        stefan.goals - p.goals,
        `Stefan Życzkowski, rocznik ${stefan.dob.slice(0, 4)}, ma więcej goli niż Bartek Sobański. Wystarczył${stefan.goals === 1 ? "" : "o"} mu ${stefan.goals === 1 ? "jeden" : stefan.goals}.`,
      );
    }
  }

  return list.items.length > before;
}

/** Shorter facts for everyone else, so each player who appeared gets a mention. */
function squadFacts(list: FactList, rest: PlayerLine[], all: PlayerLine[]) {
  const oneGame: PlayerLine[] = [];

  for (const p of rest) {
    const href = profile(p.slug);
    const games = p.games.length;
    const add = (id: string, value: string | number, text: string) => list.add(`${p.slug}-${id}`, PLAYER, value, text, href);
    const goals = p.games.reduce((sum, g) => sum + g.goals, 0);
    const assists = p.games.reduce((sum, g) => sum + g.assists, 0);
    const concededGames = p.games.filter((g) => g.conceded > 0);

    if (games === 1 && goals === 0 && assists === 0) {
      oneGame.push(p);
      continue;
    }

    if (p.dob) {
      const age = ageFrom(p.dob);
      const youngest = maxBy(
        all.filter((x) => x.dob),
        (x) => Number(x.dob!.replaceAll("-", "")),
      );
      if (youngest?.slug === p.slug && age != null && age <= 18) {
        add("youngest", p.dob.slice(0, 4), `${p.name}, rocznik ${p.dob.slice(0, 4)}, najmłodszy zawodnik w historii klubu. Debiut w wieku ${age} ${yearsWord(age)}, dziś na koncie ${games} ${matchesWord(games)}.`);
        continue;
      }
    }

    // A big win and a heavy defeat a few days apart.
    const swingWin = p.games.find((g) => g.own - g.opp >= 7);
    const swingLoss = swingWin && p.games.find((g) => g.opp - g.own >= 7 && Math.abs(Date.parse(g.date) - Date.parse(swingWin.date)) <= 7 * 86400000);
    if (swingWin && swingLoss) {
      const days = Math.round(Math.abs(Date.parse(swingLoss.date) - Date.parse(swingWin.date)) / 86400000);
      const [earlier, later] = swingWin.date < swingLoss.date ? [swingWin, swingLoss] : [swingLoss, swingWin];
      add("swing", `${score(earlier)}, ${score(later)}`, `${p.name} zagrał w obu tych meczach w odstępie ${days} ${plural(days, "dnia", "dni", "dni")}: najpierw z ${opponent(earlier.opponent)}, potem z ${opponent(later.opponent)}.`);
      continue;
    }

    const cleanSheet = p.games.find((g) => concededGames.length > 0 && g.opp === 0);
    if (cleanSheet && games <= 6) {
      add("clean-sheet", "0", `${p.name} zachował czyste konto w meczu ${score(cleanSheet)} z ${opponent(cleanSheet.opponent)}. Bramkarz też musi mieć swój dzień.`);
      continue;
    }

    if (games <= 6 && goals === 0 && assists === 0 && p.slug !== "bartlomiej-sobanski") {
      const totals = p.games.reduce((sum, g) => sum + g.own + g.opp, 0);
      const losses = p.games.filter((g) => g.outcome === "L").length;
      if (losses === 0) {
        add("unbeaten-cameo", games, `${p.name}: ${games} ${matchesWord(games)} i ani jednej porażki.`);
      } else if (concededGames.length === games) {
        const conceded = concededGames.reduce((sum, g) => sum + g.conceded, 0);
        add("keeper-cameo", conceded, `${p.name} tyle bramek puścił w ${games} meczach w bramce. Bywało gorąco.`);
      } else {
        add("cameo", totals, `${p.name} zagrał ${games} ${matchesWord(games)}, w których padło tyle goli, licząc obie strony.`);
      }
      continue;
    }

    if (games >= 5 && goals === 0 && assists >= 3 && p.games.filter((g) => g.assists > 0).every((g) => g.outcome === "W")) {
      add("assist-wins", assists, `${p.name}: tyle asyst i każda w wygranym meczu.`);
      continue;
    }

    if (assists >= 3 && p.games.filter((g) => g.assists > 0).length === 1) {
      const g = p.games.find((game) => game.assists > 0);
      if (g) {
        add("all-assists", assists, `${p.name}: wszystkie ${assists} ${assistsWord(assists)} w jednym meczu, ${score(g)} z ${opponent(g.opponent)}.`);
        continue;
      }
    }

    if (games >= 5 && goals === 1) {
      const g = p.games.find((game) => game.goals > 0);
      if (g) {
        add("only-goal", 1, `${p.name} ma jeden gol w ${games} meczach, za to w spotkaniu ${score(g)} z ${opponent(g.opponent)}.`);
        continue;
      }
    }

    if (games >= 20 && goals >= 5) {
      add("goals", goals, `${p.name}: tyle goli w ${games} meczach.`);
      continue;
    }

    if (games >= 20 && p.yellow >= 5) {
      const most = maxBy(all, (x) => x.yellow);
      add(
        "cards",
        p.yellow,
        `${p.name}: tyle żółtych kartek${most?.yellow === p.yellow ? ", najwięcej w klubie" : ""}. Sędzia go zna.`,
      );
      continue;
    }

    if (games >= 20 && goals >= 3 && p.games.filter((g) => g.goals > 0 && g.outcome === "W").length >= goals - 1) {
      const won = p.games.filter((g) => g.goals > 0 && g.outcome === "W").length;
      const scoredIn = p.games.filter((g) => g.goals > 0).length;
      add("scores-wins", `${won}/${scoredIn}`, `${p.name} trafił w ${scoredIn} meczach i ${won} z nich wygraliśmy.`);
      continue;
    }

    if (games >= 6 && p.wins / games >= 0.65) {
      add("win-rate", `${pct(p.wins, games)}%`, `Meczów wygrywamy, gdy gra ${p.name}: ${p.wins} z ${games}.`);
      continue;
    }

    if (concededGames.length >= 3) {
      const conceded = concededGames.reduce((sum, g) => sum + g.conceded, 0);
      add("keeper", conceded, `${p.name}: tyle puszczonych bramek w ${concededGames.length} meczach w bramce.`);
      continue;
    }

    add("games", games, `${p.name}: tyle meczów dla Ogniwa, ${goals} ${goalsWord(goals)} i ${assists} ${assistsWord(assists)}.`);
  }

  if (oneGame.length > 0) {
    const names = oneGame.map((p) => p.name).sort((a, b) => a.localeCompare(b, "pl"));
    const joined = names.length > 1 ? `${names.slice(0, -1).join(", ")} i ${names[names.length - 1]}` : names[0];
    list.add(
      "one-game-club",
      PLAYER,
      oneGame.length,
      `Klub jednego meczu: ${joined}. Każdy z nich zagrał raz i zostawił wpis w historii.`,
    );
  }
}

function lockerFacts(list: FactList, lines: PlayerLine[], goals: GoalRecord[]) {
  const bySlug = new Map(lines.map((p) => [p.slug, p]));

  const pairs = new Map<string, number>();
  for (const g of goals) {
    if (g.ownGoal || !g.assist || g.assist === g.scorer) continue;
    if (!bySlug.has(g.scorer) || !bySlug.has(g.assist)) continue;
    const key = `${g.assist}>${g.scorer}`;
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
  }
  const bestPair = topEntry(pairs);
  if (bestPair && bestPair[1] >= 5) {
    const [assist, scorer] = bestPair[0].split(">").map((slug) => bySlug.get(slug)!);
    list.add(
      "best-duo",
      LOCKER,
      bestPair[1],
      `${assist.name} podaje, ${scorer.name} kończy. Tyle goli padło z tych podań, najwięcej ze wszystkich par w klubie.`,
      profile(scorer.slug),
    );
  }

  const played = lines.filter((p) => p.games.length > 0);
  let bestTogether: { a: PlayerLine; b: PlayerLine; n: number } | null = null;
  for (let i = 0; i < played.length; i++) {
    for (let j = i + 1; j < played.length; j++) {
      const dates = new Set(played[i].games.map((g) => `${g.date}|${g.opponent}`));
      const n = played[j].games.filter((g) => dates.has(`${g.date}|${g.opponent}`)).length;
      if (!bestTogether || n > bestTogether.n) bestTogether = { a: played[i], b: played[j], n };
    }
  }
  if (bestTogether && bestTogether.n >= 20) {
    list.add(
      "most-together",
      LOCKER,
      bestTogether.n,
      `${bestTogether.a.name} i ${bestTogether.b.name}: tyle wspólnych meczów. Znają się na boisku bez patrzenia.`,
    );
  }

  const families = [...groupBy(played, (p) => p.surname).values()].filter((members) => members.length >= 2);
  if (families.length > 0) {
    const parts = families
      .sort((a, b) => b.length - a.length)
      .map((members) => `${members.length} ${plural(members.length, "zawodnik", "zawodników", "zawodników")} o nazwisku ${members[0].surname}`);
    list.add("families", LOCKER, families.reduce((sum, m) => sum + m.length, 0), `Rodzinny klub: ${parts.join(", ")}.`);

    const topFamily = maxBy(families, (members) => members.reduce((sum, p) => sum + p.goals, 0));
    if (topFamily) {
      const total = topFamily.reduce((sum, p) => sum + p.goals, 0);
      if (total >= 10) {
        list.add("family-goals", LOCKER, total, `${topFamily[0].surname}: tyle goli dla klubu, licząc wszystkich z tym nazwiskiem.`);
      }
    }
  }

  const withDob = played.filter((p) => p.dob);
  const oldest = minBy(withDob, (p) => Number(p.dob!.slice(0, 4)));
  const youngest = maxBy(withDob, (p) => Number(p.dob!.slice(0, 4)));
  if (oldest?.dob && youngest?.dob) {
    const gap = Number(youngest.dob.slice(0, 4)) - Number(oldest.dob.slice(0, 4));
    if (gap >= 20) {
      list.add(
        "generation-gap",
        LOCKER,
        gap,
        `${cap(yearsWord(gap))} różnicy między najstarszym a najmłodszym zawodnikiem: ${oldest.name} (${oldest.dob.slice(0, 4)}) i ${youngest.name} (${youngest.dob.slice(0, 4)}).`,
      );
    }
  }

  const firstNames = topEntry(countBy(played, (p) => p.first));
  const secondNames = [...countBy(played, (p) => p.first).entries()]
    .filter(([, n]) => firstNames && n === firstNames[1])
    .map(([name]) => name);
  if (firstNames && firstNames[1] >= 3) {
    list.add(
      "first-names",
      LOCKER,
      firstNames[1],
      secondNames.length > 1
        ? `Tylu zawodników nosi imiona ${secondNames.join(" i ")}. Na treningu lepiej wołać po nazwisku.`
        : `Zawodników o imieniu ${firstNames[0]}. Na treningu lepiej wołać po nazwisku.`,
    );
  }

  const everPresent = maxBy(played, (p) => p.games.length);
  const totalMatches = Math.max(...played.map((p) => p.games.length), 0);
  if (everPresent && totalMatches >= 20) {
    list.add(
      "most-games",
      LOCKER,
      everPresent.games.length,
      `${everPresent.name}: tyle meczów, najwięcej w klubie. Bez niego to już nie byłoby Ogniwo.`,
      profile(everPresent.slug),
    );
  }

  const years = new Set(played.flatMap((p) => p.games.map((g) => g.date.slice(0, 4)))).size;
  if (years >= 3) {
    list.add("club-years", LOCKER, years, `${cap(yearsWord(years))} gramy w lidze i wciąż nam mało.`);
  }
}

/**
 * Club trivia computed from cached data. Every fact checks its own condition,
 * so stale or no-longer-true ones simply disappear after the next sync.
 */
export function buildFacts(players: PlayerProfile[], matches: TeamMatch[], goals: GoalRecord[]): Fact[] {
  const list = new FactList();
  const played = toPlayed(matches);
  const lines = players.map(toPlayerLine);
  const bySlug = new Map(lines.map((p) => [p.slug, p]));
  const names = new Map(lines.map((p) => [p.slug, p.name]));

  teamFacts(list, played, goals);
  matchFacts(list, played, goals, names);
  calendarFacts(list, played, goals);

  const rest: PlayerLine[] = [];
  for (const line of [...lines].sort((a, b) => b.games.length - a.games.length)) {
    if (line.games.length === 0) continue;
    if (!starFacts(list, line, goals, bySlug)) rest.push(line);
  }
  squadFacts(list, rest, lines);
  lockerFacts(list, lines, goals);

  return list.items;
}

/** Random order with no two facts from the same category in a row, when possible. */
export function shuffleFacts(facts: Fact[], random: () => number = Math.random): Fact[] {
  const queues = [...groupBy(facts, (fact) => fact.category).values()].map((queue) => {
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    return queue;
  });

  // Always draw from the category with the most facts left, never the one just shown.
  const out: Fact[] = [];
  let left = facts.length;
  while (left > 0) {
    const last = out[out.length - 1]?.category;
    const candidates = queues.filter((queue) => queue.length > 0 && queue[0].category !== last);
    const from = candidates.length > 0 ? candidates : queues.filter((queue) => queue.length > 0);
    const queue = maxBy(from, (q) => q.length + random())!;
    out.push(queue.shift()!);
    left -= 1;
  }
  return out;
}
