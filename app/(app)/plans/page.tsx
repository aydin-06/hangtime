import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, Plus } from "lucide-react";
import { GroupCalendar } from "@/components/availability/GroupCalendar";
import { PlanCard } from "@/components/plans/PlanCard";
import { Button } from "@/components/ui/button";
import { requireMember } from "@/lib/auth";
import { getCalendarPlans, getMembers, getPlaces, getPlans, getTrips } from "@/lib/data";
import { planWhere, splitPlans } from "@/lib/plans";
import { addDaysKey, ptToDate, todayKey, weekStartKey } from "@/lib/time";

export const metadata: Metadata = { title: "Plans" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const EMPTY_AVAILABILITY = { members: [], busyBlocks: [], conflicts: [], skips: [], confirmedPlans: [] };

export default async function PlansPage({ searchParams }: { searchParams: SearchParams }) {
  const { userId } = await requireMember("/plans");
  const sp = await searchParams;

  // The "Confirmed plans" calendar opens on the current week; ?week=YYYY-MM-DD moves it.
  const now = new Date();
  const weekParam = Array.isArray(sp.week) ? sp.week[0] : sp.week;
  const week = weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? weekStartKey(ptToDate(weekParam, 720)) : weekStartKey(now);
  const from = ptToDate(week, 0);
  const to = ptToDate(addDaysKey(week, 7), 0);

  const [plans, places, members, trips, weekPlans] = await Promise.all([
    getPlans(),
    getPlaces(),
    getMembers(),
    getTrips(),
    getCalendarPlans(from, to),
  ]);
  const tripsById = new Map(trips.map((t) => [t.id, { name: t.name, slug: t.slug }]));
  const placesById = new Map(places.map((p) => [p.id, p]));
  const membersById = new Map(members.map((m) => [m.id, m]));
  const { upcoming, past } = splitPlans(plans);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3 max-lg:justify-end">
        <h1 className="page-title max-lg:sr-only">Plans</h1>
        <Button asChild>
          <Link href="/plans/new">
            <Plus /> New plan
          </Link>
        </Button>
      </header>

      {upcoming.length === 0 ? (
        <div className="card-surface flex flex-col items-center px-6 py-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-sun/30 text-ink">
            <CalendarPlus className="size-7" aria-hidden />
          </span>
          <h2 className="mt-4 text-2xl">Nothing planned yet</h2>
          <p className="mt-1 max-w-sm text-muted-foreground">
            Pick a time when most of you are free and propose something.
          </p>
          <Button asChild className="mt-5" size="lg">
            <Link href="/plans/new">New plan</Link>
          </Button>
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

      <section aria-labelledby="confirmed-heading" className="space-y-3">
        <GroupCalendar
          variant="confirmedOnly"
          data={EMPTY_AVAILABILITY}
          members={[]}
          meId={userId}
          plans={weekPlans}
          weekStart={week}
          todayKey={todayKey(now)}
          nowIso={now.toISOString()}
          hrefs={{ weekPrefix: "/plans?week=", dayPrefix: "/plans", thisWeek: "/plans", today: "/plans" }}
          heading={
            <h2 id="confirmed-heading" className="font-display text-2xl leading-tight">
              Confirmed plans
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
    </div>
  );
}
