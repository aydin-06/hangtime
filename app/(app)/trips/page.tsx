import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ArchivedTrips } from "@/components/trips/ArchivedTrips";
import { TripCard } from "@/components/trips/TripCard";
import { requireMember } from "@/lib/auth";
import { getMembers, getTripSummaries, getTripsMenu } from "@/lib/data";
import { canPlanTrips } from "@/lib/roles";
import { tripStatus } from "@/lib/trips";

export const metadata: Metadata = { title: "Trips" };

export default async function TripsPage() {
  const { profile } = await requireMember("/trips");
  const planner = canPlanTrips(profile);
  const now = new Date();
  const [summaries, members, menu] = await Promise.all([getTripSummaries(now), getMembers(), getTripsMenu(planner)]);

  const upcoming = summaries.filter((s) => tripStatus(s.trip, now) !== "past").sort((a, b) => a.trip.start_date.localeCompare(b.trip.start_date));
  const archived = summaries.filter((s) => tripStatus(s.trip, now) === "past").sort((a, b) => b.trip.end_date.localeCompare(a.trip.end_date));
  const byId = new Map(members.map((m) => [m.id, m]));
  const waiting = planner ? menu.pending : 0;

  return (
    <div className="mx-auto max-w-[960px] space-y-5">
      <header className="flex items-center justify-between gap-3">
        <h1 className="page-title">Trips</h1>
        {planner && (
          <Link
            href="/trips/new"
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink no-underline hover:bg-sand hover:text-ink"
          >
            <Plus className="size-4" aria-hidden /> New trip
          </Link>
        )}
      </header>

      {waiting > 0 && (
        <Link
          href="/trips/review"
          className="flex min-h-11 items-center justify-between rounded-xl bg-sun px-3.5 text-sm font-semibold text-ink no-underline hover:text-ink"
        >
          <span>
            {waiting} trip {waiting === 1 ? "edit" : "edits"} waiting for your review
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}

      <section aria-labelledby="upcoming-heading" className="space-y-3.5">
        <h2 id="upcoming-heading" className="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          Upcoming
        </h2>
        {upcoming.length === 0 ? (
          <p className="rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4 text-sm text-muted-foreground">No trips coming up.</p>
        ) : (
          <ul className="grid gap-3.5 md:grid-cols-2">
            {upcoming.map((s) => (
              <li key={s.trip.id} className="flex">
                <div className="flex w-full flex-col [&>a]:grow">
                  <TripCard s={s} members={byId} now={now} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ArchivedTrips rows={archived} planner={planner} />
    </div>
  );
}
