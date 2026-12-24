import { groupAchievements } from "@/lib/data/achievements";
import styles from "./PlayerAchievements.module.css";

export function PlayerAchievements({ items }: { items: string[] }) {
  const groups = groupAchievements(items);
  if (groups.length === 0) return null;

  return (
    <aside className={styles.wrap} aria-label="Osiągnięcia">
      <span className={styles.label}>Osiągnięcia</span>
      <ul className={styles.list}>
        {groups.map((group) => (
          <li key={group.title} className={styles.item}>
            <span className={styles.title}>{group.title}</span>
            {group.details.length > 0 && (
              <span className={styles.details}>{group.details.join(" · ")}</span>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}
