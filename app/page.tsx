import { getTeamOverview } from "@/lib/data/queries";
import { ScorerPodium } from "@/components/home/ScorerPodium";
import { LastMatch } from "@/components/home/LastMatch";
import { MatchList } from "@/components/stats/MatchList";
import { SectionShell } from "@/components/stats/SectionShell";
import { SectionHeading } from "@/components/stats/SectionHeading";
import { LinkButton } from "@/components/ui/Button";
import { HomeLanding } from "@/components/branding/HomeLanding";
import { ClubRecord } from "@/components/home/ClubRecord";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { data } = await getTeamOverview();
  const { record, topScorers, recentMatches, matches } = data;

  return (
    <>
      <HomeLanding />

      {record && <ClubRecord record={record} matches={matches} />}

      {topScorers.length > 0 && (
        <section className="section container">
          <SectionHeading
            title="Najlepsi strzelcy"
            size="hero"
            action={<LinkButton href="/players" variant="navy">Wszyscy zawodnicy</LinkButton>}
          />
          <ScorerPodium players={topScorers} />
        </section>
      )}

      {recentMatches.length > 0 && (
        <section className="section container">
          <SectionHeading
            title="Ostatnie mecze"
            size="hero"
            action={<LinkButton href="/mecze" variant="navy">Wszystkie mecze</LinkButton>}
          />
          <LastMatch match={recentMatches[0]} />
          {recentMatches.length > 1 && (
            <SectionShell blur={recentMatches.length - 1 > 4}>
              <MatchList matches={recentMatches.slice(1)} />
            </SectionShell>
          )}
        </section>
      )}

      {!record && topScorers.length === 0 && (
        <section className="section container">
          <p className={styles.empty}>
            Brak danych w pamięci podręcznej. Uruchom synchronizację, aby wczytać
            statystyki drużyny.
          </p>
        </section>
      )}
    </>
  );
}
