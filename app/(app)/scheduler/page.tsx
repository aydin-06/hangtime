import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { GroupCalendar } from "@/components/availability/GroupCalendar";
import { AskInput } from "@/components/home/AskInput";
import { NewMemberBanner } from "@/components/home/NewMemberBanner";
import { PlanCard } from "@/components/plans/PlanCard";
import { Button } from "@/components/ui/button";
import { requireMember } from "@/lib/auth";
import { getCalendarImports, getCalendarPlans, getMembers, getMySchedule, getPlaces, getPlans, getTrips } from "@/lib/data";
import { publicEnv } from "@/lib/env";
import { planWhere, splitPlans } from "@/lib/plans";
import { addDaysKey, ptToDate, todayKey, weekStartKey } from "@/lib/time";

export const metadata: Metadata = { title: "Overview" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const EMPTY_AVAILABILITY = { members: [], busyBlocks: [], conflicts: [], skips: [], confirmedPlans: [] };

/**
 * The Overview: what's happening. Upcoming plans as cards with RSVP, then a week calendar of every confirmed and
 * proposed plan, then the past ones, and the Ask pill. (Finding a time lives on the Plan tab.)
 */
export default async function OverviewPage({ searchParams }: { searchParams: SearchParams }) {
  const { userId } = await requireMember("/scheduler");
  const sp = await searchParams;

  // The week calendar opens on the current week; ?week=YYYY-MM-DD moves it.
  const now = new Date();
  const weekParam = Array.isArray(sp.week) ? sp.week[0] : sp.week;
  const week = weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? weekStartKey(ptToDate(weekParam, 720)) : weekStartKey(now);
  const from = ptToDate(week, 0);
  const to = ptToDate(addDaysKey(week, 7), 0);

  const [plans, places, members, trips, weekPlans, mine, imports] = await Promise.all([
    getPlans(),
    getPlaces(),
    getMembers(),
    getTrips(),
    getCalendarPlans(from, to),
    getMySchedule(userId),
    getCalendarImports(),
  ]);
  const tripsById = new Map(trips.map((t) => [t.id, { name: t.name, slug: t.slug }]));
  const placesById = new Map(places.map((p) => [p.id, p]));
  const membersById = new Map(members.map((m) => [m.id, m]));
  const split = splitPlans(plans, now);
  // Cancelled plans are not "upcoming" here (they are still reachable by their link).
  const upcoming = split.upcoming.filter((p) => p.status !== "cancelled");
  const past = split.past;
  const nothingSetUp = mine.blocks.length === 0 && mine.conflicts.length === 0 && imports.length === 0;

  return (
    <div className="space-y-6">
      {/* On phones the Scheduler title and tab row above already say where you are. */}
      <h1 className="page-title max-lg:sr-only">Overview</h1>

      {nothingSetUp && <NewMemberBanner />}

      <section aria-labelledby="upcoming-heading" className="space-y-3">
        <h2 id="upcoming-heading" className="font-display text-2xl leading-tight">
          Upcoming plans
        </h2>
        {upcoming.length === 0 ? (
          <div className="card-surface flex flex-col items-center px-6 py-12 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-sun/30 text-ink">
              <CalendarPlus className="size-7" aria-hidden />
            </span>
            <h3 className="mt-4 text-2xl">Nothing planned yet</h3>
            <p className="mt-1 max-w-sm text-muted-foreground">Pick a time when most of you are free and propose something.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" variant="outline">
                <Link href="/schedule">Find a time</Link>
              </Button>
              <Button asChild size="lg">
                <Link href="/plans/new">New plan</Link>
              </Button>
            </div>
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {upcoming.map((p) => (
              <li key={p.id}>
                <PlanCard
                  plan={p}
                  where={planWhere(p, placesById)}
                  membersById={membersById}
                  meId={userId}
                  showRsvp
                  trip={p.trip_id ? (tripsById.get(p.trip_id) ?? null) : null}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="week-heading" className="space-y-3">
        <GroupCalendar
          variant="plansOnly"
          data={EMPTY_AVAILABILITY}
          members={[]}
          meId={userId}
          plans={weekPlans}
          weekStart={week}
          todayKey={todayKey(now)}
          nowIso={now.toISOString()}
          hrefs={{ weekPrefix: "/scheduler?week=", dayPrefix: "/scheduler", thisWeek: "/scheduler", today: "/scheduler" }}
          heading={
            <h2 id="week-heading" className="font-display text-2xl leading-tight">
              This week&apos;s plans
            </h2>
          }
        />
      </section>

      {past.length > 0 && (
        <details className="group rounded-2xl">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
            <span className="transition-transform duration-150 group-open:rotate-90" aria-hidden>
              ›
            </span>
            Past ({past.length})
          </summary>
          <ul className="mt-3 grid gap-4 md:grid-cols-2">
            {past.map((p) => (
              <li key={p.id}>
                <PlanCard
                  plan={p}
                  where={planWhere(p, placesById)}
                  membersById={membersById}
                  meId={userId}
                  past
                  trip={p.trip_id ? (tripsById.get(p.trip_id) ?? null) : null}
                />
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Phones: the Ask pill sits in the bottom bar (AppShell). From desktop width it sticks here. */}
      <div className="sticky bottom-4 z-10 hidden pt-2 lg:block">
        <AskInput appName={publicEnv.appName} />
      </div>
    </div>
  );
}
