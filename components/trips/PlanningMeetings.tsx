import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { PlanCard } from "@/components/plans/PlanCard";
import { planWhere, splitPlans } from "@/lib/plans";
import type { MemberWithAvatar, Place, PlanWithRsvps } from "@/lib/types";

/** Scheduler plans tagged to this trip. The meeting itself is scheduled in the Scheduler. */
export function PlanningMeetings({
  trip,
  plans,
  places,
  members,
  meId,
  canSchedule,
}: {
  trip: { name: string; slug: string };
  plans: PlanWithRsvps[]; // already filtered to this trip
  places: Place[];
  members: MemberWithAvatar[];
  meId: string;
  canSchedule: boolean;
}) {
  const placesById = new Map(places.map((p) => [p.id, p]));
  const membersById = new Map(members.map((m) => [m.id, m]));
  const { upcoming, past } = splitPlans(plans);

  return (
    <section aria-labelledby="planning" className="space-y-3">
      <h2 id="planning" className="font-display text-[1.375rem] leading-tight">
        Planning meetings
      </h2>

      {upcoming.length === 0 ? (
        <p className="rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4 text-sm text-muted-foreground">No planning meeting scheduled yet.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {upcoming.map((p) => (
            <li key={p.id}>
              <PlanCard plan={p} where={planWhere(p, placesById)} membersById={membersById} meId={meId} showRsvp />
            </li>
          ))}
        </ul>
      )}

      {canSchedule && (
        <Link
          href={`/plans/new?trip=${trip.slug}`}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-5 text-[0.9375rem] font-semibold text-ink no-underline transition-colors duration-150 hover:bg-sand"
        >
          <CalendarPlus className="size-4" aria-hidden /> Schedule a planning meeting
        </Link>
      )}

      {past.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
            <span className="transition-transform duration-150 group-open:rotate-90" aria-hidden>
              ›
            </span>
            Past meetings ({past.length})
          </summary>
          <ul className="mt-3 grid gap-4 md:grid-cols-2">
            {past.map((p) => (
              <li key={p.id}>
                <PlanCard plan={p} where={planWhere(p, placesById)} membersById={membersById} meId={meId} past />
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
