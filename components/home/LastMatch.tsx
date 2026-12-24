import { TEAM_NAME } from "@/lib/fls/config";
import { formatDate } from "@/lib/client/format";
import { readMatchScore } from "@/lib/stats/matches";
import type { TeamMatch } from "@/lib/types/team";
import styles from "./LastMatch.module.css";

const OUTCOME_LABEL = { W: "Z", D: "R", L: "P" } as const;

function sideScore(match: TeamMatch, side: "home" | "away"): number | null {
  const direct = side === "home" ? match.scoreHome : match.scoreAway;
  if (direct != null) return direct;
  const parsed = match.result.split("-").map((part) => Number(part.trim()));
  if (parsed.length === 2 && parsed.every(Number.isFinite)) {
    return side === "home" ? parsed[0] : parsed[1];
  }
  return null;
}

export function LastMatch({ match }: { match: TeamMatch }) {
  const score = readMatchScore(match);
  const homeScore = sideScore(match, "home");
  const awayScore = sideScore(match, "away");
  const meta = [formatDate(match.date), match.time, match.pitch].filter(Boolean).join(" · ");

  return (
    <article className={styles.board} aria-label={`Ostatni mecz: ${match.home} ${match.result} ${match.away}`}>
      <div className={styles.row}>
        <p className={`${styles.team} ${match.home === TEAM_NAME ? styles.own : ""}`}>{match.home}</p>
        <p className={styles.score}>
          {homeScore != null && awayScore != null ? (
            <>
              <span>{homeScore}</span>
              <span className={styles.dash}>-</span>
              <span>{awayScore}</span>
            </>
          ) : (
            match.result
          )}
        </p>
        <p className={`${styles.team} ${styles.away} ${match.away === TEAM_NAME ? styles.own : ""}`}>
          {match.away}
        </p>
      </div>
      <p className={styles.meta}>
        {score && <span className={`${styles.pill} ${styles[score.outcome]}`}>{OUTCOME_LABEL[score.outcome]}</span>}
        <span>{meta}</span>
      </p>
    </article>
  );
}
