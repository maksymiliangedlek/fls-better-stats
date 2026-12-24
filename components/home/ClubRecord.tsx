import type { TeamRecord } from "@/lib/stats/aggregates";
import type { TeamMatch } from "@/lib/types/team";
import { MatchHistory } from "./MatchHistory";
import styles from "./ClubRecord.module.css";

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

export function ClubRecord({
  record,
  matches,
}: {
  record: TeamRecord;
  matches: TeamMatch[];
}) {
  return (
    <section className={styles.band} aria-label="Bilans klubu">
      <div className={styles.inner}>
        <p className={styles.hero}>
          <span className={styles.goals}>{record.goalsFor}</span>
          <span className={styles.goalsLabel}>bramki</span>
        </p>
        <dl className={styles.side}>
          <div className={styles.stat}>
            <dt>Mecze</dt>
            <dd>{record.played}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Bilans</dt>
            <dd>{signed(record.goalDifference)}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Wygrane / remisy / porażki</dt>
            <dd>
              {record.wins}
              <span className={styles.sep}>/</span>
              {record.draws}
              <span className={styles.sep}>/</span>
              {record.losses}
            </dd>
          </div>
        </dl>
      </div>
      <MatchHistory matches={matches} />
    </section>
  );
}
