import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { getTrips } from "@/lib/data";
import { countdownLabel, tripRange, tripStatus } from "@/lib/trips";

export const metadata: Metadata = { title: "Trips" };

export default async function TripsPage() {
  await requireMember("/trips");
  const trips = await getTrips();
  const now = new Date();
  const upcoming = trips.filter((t) => tripStatus(t, now) !== "past");
  const past = trips.filter((t) => tripStatus(t, now) === "past").reverse();

  const list = (rows: typeof trips) => (
    <ul className="space-y-2.5">
      {rows.map((t) => (
        <li key={t.id}>
          <Link href={`/trips/${t.slug}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 text-ink no-underline transition-shadow duration-150 hover:shadow-[0_2px_8px_rgba(30,42,38,.1)]">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{t.name}</span>
              <span className="block text-sm text-muted-foreground">
                {t.destination ? `${t.destination} · ` : ""}
                {tripRange(t)}
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-sand px-3 py-1 text-sm font-semibold">{countdownLabel(t, now)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="page-title">Trips</h1>
      {upcoming.length === 0 ? <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted-foreground">No trips coming up.</p> : list(upcoming)}
      {past.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.06em] text-muted-foreground">Past trips</h2>
          {list(past)}
        </section>
      )}
    </div>
  );
}
