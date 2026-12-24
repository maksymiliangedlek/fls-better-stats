"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/client/useMediaQuery";
import type { Fact } from "@/lib/stats/facts";
import styles from "./FactsSlider.module.css";

const ROTATE_MS = 14_000;
const TICK_MS = 100;
const SWIPE_PX = 48;

export function FactsSlider({ facts }: { facts: Fact[] }) {
  const reduced = usePrefersReducedMotion();
  const [[index, direction], setSlide] = useState<[number, number]>([0, 1]);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const elapsed = useRef(0);
  const barRef = useRef<HTMLSpanElement>(null);
  const dragStart = useRef<number | null>(null);
  const dragged = useRef(false);
  const count = facts.length;

  const go = useCallback(
    (step: number) => {
      if (count === 0) return;
      elapsed.current = 0;
      if (barRef.current) barRef.current.style.transform = "scaleX(0)";
      setSlide(([current]) => [(current + step + count) % count, step]);
    },
    [count],
  );

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const running = !reduced && !paused && !hovered && !focused && !hidden && count > 1;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      elapsed.current += TICK_MS;
      if (elapsed.current >= ROTATE_MS) {
        go(1);
      } else if (barRef.current) {
        barRef.current.style.transform = `scaleX(${elapsed.current / ROTATE_MS})`;
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [running, go]);

  if (count === 0) return null;

  const fact = facts[index];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    dragStart.current = event.clientX;
    dragged.current = false;
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStart.current == null) return;
    const delta = event.clientX - dragStart.current;
    dragStart.current = null;
    if (Math.abs(delta) >= SWIPE_PX) {
      dragged.current = true;
      go(delta < 0 ? 1 : -1);
    }
  };

  const slide = reduced
    ? { initial: false as const, animate: { opacity: 1, x: 0 }, exit: { opacity: 1, x: 0 } }
    : {
        initial: { opacity: 0, x: direction * 56 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: direction * -56 },
      };

  const body = (
    <>
      <span className={styles.value}>{fact.value}</span>
      <span className={styles.text}>{fact.text}</span>
    </>
  );

  return (
    <div
      className={styles.wrap}
      role="region"
      aria-roledescription="karuzela"
      aria-label="Ciekawostki"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <div className={styles.head}>
        <p className={styles.category}>{fact.category}</p>
      </div>

      <div
        className={styles.stage}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (dragStart.current = null)}
        onClickCapture={(event) => {
          if (dragged.current) {
            event.preventDefault();
            event.stopPropagation();
            dragged.current = false;
          }
        }}
      >
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={fact.id}
            className={styles.slide}
            {...slide}
            transition={{ duration: reduced ? 0 : 0.32, ease: [0.32, 0.72, 0, 1] }}
          >
            {fact.href ? (
              <Link
                href={fact.href}
                className={styles.body}
                draggable={false}
                aria-label={`${fact.value}. ${fact.text} Zobacz profil zawodnika.`}
              >
                {body}
              </Link>
            ) : (
              <div className={styles.body}>{body}</div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <p className={styles.srOnly} aria-live="polite">
        {fact.value}. {fact.text}
      </p>

      <div className={styles.foot}>
        <span className={styles.track} aria-hidden="true">
          <span ref={barRef} className={styles.bar} />
        </span>
        <div className={styles.controls}>
          <button type="button" className={styles.control} onClick={() => go(-1)} aria-label="Poprzednia ciekawostka">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {!reduced && (
            <button
              type="button"
              className={styles.control}
              onClick={() => setPaused((value) => !value)}
              aria-label={paused ? "Wznów przewijanie" : "Zatrzymaj przewijanie"}
              aria-pressed={paused}
            >
              {paused ? (
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M8 5l11 7-11 7z" fill="currentColor" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
                </svg>
              )}
            </button>
          )}
          <button type="button" className={styles.control} onClick={() => go(1)} aria-label="Następna ciekawostka">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
