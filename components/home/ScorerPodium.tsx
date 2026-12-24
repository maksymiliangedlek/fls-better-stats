import Link from "next/link";
import { PlayerProfileCard } from "@/components/cards/PlayerProfileCard";
import type { LeaderboardEntry } from "@/lib/stats/leaderboards";
import styles from "./ScorerPodium.module.css";

function PodiumSlot({
  player,
  place,
  size,
}: {
  player: LeaderboardEntry;
  place: 1 | 2 | 3;
  size: "leader" | "side";
}) {
  return (
    <div className={`${styles.slot} ${size === "leader" ? styles.leader : styles.side}`}>
      <span className={styles.goals} aria-hidden="true">
        {player.goals}
      </span>
      <div className={styles.card}>
        <PlayerProfileCard player={player} />
      </div>
      <p className={styles.place}>{place}</p>
    </div>
  );
}

export function ScorerPodium({ players }: { players: LeaderboardEntry[] }) {
  const [first, second, third, ...rest] = players;

  return (
    <div className={styles.wrap}>
      <div className={styles.podium}>
        {second && <PodiumSlot player={second} place={2} size="side" />}
        {first && <PodiumSlot player={first} place={1} size="leader" />}
        {third && <PodiumSlot player={third} place={3} size="side" />}
      </div>
      {rest.length > 0 && (
        <ol className={styles.rest} start={4}>
          {rest.map((player, index) => (
            <li key={player.slug} className={styles.row}>
              <span className={styles.rank}>{index + 4}</span>
              <Link href={`/players/${player.slug}`} className={styles.name}>
                {player.name}
              </Link>
              <span className={styles.stat}>{player.goals} G</span>
              <span className={styles.statMuted}>{player.assists} A</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
