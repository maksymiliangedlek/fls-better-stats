import type { ReactNode } from "react";
import styles from "./SectionHeading.module.css";

export function SectionHeading({
  title,
  action,
  size = "page",
}: {
  title: string;
  action?: ReactNode;
  size?: "page" | "hero";
}) {
  return (
    <div className={styles.wrap}>
      <h2 className={`${styles.title} ${size === "hero" ? styles.hero : ""}`}>{title}</h2>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
