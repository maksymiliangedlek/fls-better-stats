"use client";

import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { formatDate } from "@/lib/client/format";
import { usePrefersReducedMotion } from "@/lib/client/useMediaQuery";
import { readMatchScore, type MatchScore } from "@/lib/stats/matches";
import type { TeamMatch } from "@/lib/types/team";
import styles from "./MatchHistory.module.css";

interface HistoryMatch {
  match: TeamMatch;
  score: MatchScore;
}

function describe(item: HistoryMatch): string {
  const { match, score } = item;
  return `${score.opponent}, ${formatDate(match.date)}, ${score.own}:${score.opp}`;
}

export function MatchHistory({ matches }: { matches: TeamMatch[] }) {
  const reduced = usePrefersReducedMotion();
  const items = useMemo(() => {
    const chronological = [...matches].reverse();
    return chronological.flatMap((match) => {
      const score = readMatchScore(match);
      return score ? [{ match, score }] : [];
    });
  }, [matches]);

  const maxMargin = useMemo(
    () => Math.max(1, ...items.map((item) => Math.abs(item.score.own - item.score.opp))),
    [items],
  );

  const [active, setActive] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [bandNode, setBandNode] = useState<HTMLDivElement | null>(null);
  const current = active != null ? items[active] : null;

  useEffect(() => {
    if (reduced) {
      setRevealed(true);
      return;
    }
    if (!bandNode) return;

    const check = () => {
      const rect = bandNode.getBoundingClientRect();
      const visible = rect.top < window.innerHeight * 0.82 && rect.bottom > window.innerHeight * 0.18;
      if (visible) setRevealed(true);
    };

    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [bandNode, reduced]);

  const move = (next: number) => {
    if (items.length === 0) return;
    setActive(Math.max(0, Math.min(items.length - 1, next)));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      move((active ?? -1) + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      move((active ?? items.length) - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      move(0);
    } else if (event.key === "End") {
      event.preventDefault();
      move(items.length - 1);
    }
  };

  if (items.length === 0) return null;

  return (
    <div className={styles.wrap} ref={setBandNode}>
      <div className={styles.head}>
        <p className={styles.caption}>Historia meczów</p>
        <p className={styles.detail} aria-live="polite">
          {current ? describe(current) : "Najedź albo użyj strzałek"}
        </p>
      </div>
      <div
        className={`${styles.chart} ${revealed || reduced ? styles.revealed : ""}`}
        role="listbox"
        tabIndex={0}
        aria-label="Historia wszystkich meczów"
        aria-activedescendant={active != null ? `match-bar-${active}` : undefined}
        onKeyDown={onKeyDown}
        onMouseLeave={() => setActive(null)}
      >
        {items.map((item, index) => {
          const margin = Math.abs(item.score.own - item.score.opp);
          const height = item.score.outcome === "D" ? 10 : Math.max(14, (margin / maxMargin) * 100);
          return (
            <button
              key={`${item.match.date}-${item.match.gameId ?? index}`}
              id={`match-bar-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={active === index}
              aria-label={describe(item)}
              className={`${styles.col} ${active === index ? styles.active : ""}`}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onClick={() => setActive(index)}
            >
              <span className={styles.up}>
                {item.score.outcome === "W" && (
                  <span className={`${styles.bar} ${styles.win}`} style={{ height: `${height}%` }} />
                )}
              </span>
              <span className={styles.axis}>
                {item.score.outcome === "D" && <span className={styles.draw} />}
              </span>
              <span className={styles.down}>
                {item.score.outcome === "L" && (
                  <span className={`${styles.bar} ${styles.loss}`} style={{ height: `${height}%` }} />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
