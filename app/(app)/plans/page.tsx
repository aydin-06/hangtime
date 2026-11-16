import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, Plus } from "lucide-react";
import { PlanCard } from "@/components/plans/PlanCard";
import { Button } from "@/components/ui/button";
import { requireMember } from "@/lib/auth";
import { getMembers, getPlaces, getPlans, getTrips } from "@/lib/data";
import { planWhere, splitPlans } from "@/lib/plans";

export const metadata: Metadata = { title: "Plans" };

export default async function PlansPage() {
  const { userId } = await requireMember("/plans");
  const [plans, places, members, trips] = await Promise.all([getPlans(), getPlaces(), getMembers(), getTrips()]);
  const tripsById = new Map(trips.map((t) => [t.id, { name: t.name, slug: t.slug }]));
  const placesById = new Map(places.map((p) => [p.id, p]));
  const membersById = new Map(members.map((m) => [m.id, m]));
  const { upcoming, past } = splitPlans(plans);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="page-title">Plans</h1>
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
