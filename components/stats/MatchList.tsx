import { TEAM_NAME } from "@/lib/fls/config";
import { readMatchScore } from "@/lib/stats/matches";
import type { TeamMatch } from "@/lib/types/team";
import { formatDate } from "@/lib/client/format";
import styles from "./MatchList.module.css";

export function MatchList({ matches }: { matches: TeamMatch[] }) {
  return (
    <ul className={styles.list}>
      {matches.map((m, i) => {
        const score = readMatchScore(m);
        const res = score?.outcome ?? null;
        return (
          <li key={`${m.date}-${m.time ?? ""}-${i}`} className={styles.row}>
            <span className={styles.when}>
              <span className={styles.date}>{formatDate(m.date)}</span>
              {m.time && <span className={styles.time}>{m.time}</span>}
            </span>
            <span className={styles.teams}>
              <span className={m.home === TEAM_NAME ? styles.own : ""}>{m.home}</span>
              <span className={styles.score}>{m.result}</span>
              <span className={m.away === TEAM_NAME ? styles.own : ""}>{m.away}</span>
            </span>
            {res && <span className={`${styles.pill} ${styles[res]}`}>{res}</span>}
          </li>
        );
      })}
    </ul>
  );
}
