import Link from "next/link";
import { formatInTimeZone } from "date-fns-tz";
import type { PlanWithRsvps } from "@/lib/types";
import type { TripRow } from "@/lib/data";
import { needsPlacePrompt } from "@/lib/plan-place";
import { TZ, fmtTimeShort, ptDateKey } from "@/lib/time";
import { tripDays, tripRange, tripStatus } from "@/lib/trips";

export type ComingUpCard =
  | { kind: "plan"; key: string; href: string; when: string; confirmed: boolean; title: string; meta: string; sortKey: string; addPlace?: string }
  | { kind: "trip"; key: string; href: string; when: string; title: string; meta: string; sortKey: string };

/**
 * Plans (proposed or confirmed, next 30 days) merged with trips that haven't ended. At most 8. For the person
 * who made a confirmed plan with a typed-in location they haven't dealt with yet, the card carries that place
 * (`addPlace`) so Home can offer "Add {place} to the map?" (no search here, so Home never waits on it).
 */
export function buildComingUp(plans: PlanWithRsvps[], trips: TripRow[], now = new Date(), meId?: string): ComingUpCard[] {
  const today = ptDateKey(now);
  const cards: ComingUpCard[] = [];

  for (const p of plans) {
    if (p.status === "cancelled") continue;
    const start = new Date(p.starts_at);
    const end = new Date(p.ends_at);
    const within30 = start.getTime() <= now.getTime() + 30 * 24 * 3600 * 1000;
    if (end.getTime() < now.getTime() || !within30) continue;
    const within7 = start.getTime() <= now.getTime() + 7 * 24 * 3600 * 1000 && ptDateKey(start) >= today;
    const going = p.rsvps.filter((r) => r.response === "in").length;
    cards.push({
      kind: "plan",
      key: `plan-${p.id}`,
      href: `/plans/${p.id}`,
      when: within7 ? `${formatInTimeZone(start, TZ, "EEE")} ${fmtTimeShort(start)}` : formatInTimeZone(start, TZ, "EEE MMM d"),
      confirmed: p.status === "confirmed",
      title: p.title,
      meta: `${going} in${p.status === "confirmed" ? " · confirmed" : ""}`,
      sortKey: `${ptDateKey(start)}a`,
      addPlace: meId && needsPlacePrompt(p, meId) ? (p.custom_location ?? "").trim() : undefined,
    });
  }

  for (const t of trips) {
    if (t.archived_at || tripStatus(t, now) === "past") continue;
    const days = tripDays(t).length;
    cards.push({
      kind: "trip",
      key: `trip-${t.slug}`,
      href: `/trips/${t.slug}`,
      when: tripRange(t),
      title: t.name,
      meta: `Trip · ${days} day${days === 1 ? "" : "s"}`,
      sortKey: `${t.start_date < today ? today : t.start_date}b`, // a trip under way counts as today
    });
  }

  return cards.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(0, 8);
}

// Concept A: 150 px white cards, 16 px radius, a date pill, title, and a muted line.
const CARD =
  "flex w-[150px] shrink-0 flex-col gap-1.5 rounded-2xl border border-line bg-surface p-3 text-ink no-underline transition-shadow duration-150 hover:shadow-[0_2px_8px_rgba(30,42,38,.1)]";

export function ComingUp({ cards }: { cards: ComingUpCard[] }) {
  return (
    <section aria-labelledby="coming-up" className="space-y-2.5">
      <h2 id="coming-up" className="text-[0.8125rem] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
        Coming up
      </h2>
      <ul className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
        {cards.length === 0 ? (
          <li>
            <div className={CARD}>
              <span className="font-semibold leading-tight">Nothing coming up yet</span>
              <Link href="/plans/new" className="inline-flex min-h-11 items-center text-sm font-semibold text-cypress underline-offset-4 hover:underline">
                Make a plan
              </Link>
            </div>
          </li>
        ) : (
          cards.map((c) => (
            <li key={c.key} className="flex w-[150px] shrink-0 flex-col gap-1.5">
              <Link href={c.href} className={CARD}>
                <span
                  className={
                    "inline-flex self-start rounded-full px-2 py-[3px] text-xs font-semibold " +
                    (c.kind === "trip"
                      ? "bg-cypress text-white"
                      : c.confirmed
                        ? "bg-sun text-ink"
                        : "bg-sand text-ink")
                  }
                >
                  {c.when}
                </span>
                <span className="text-[0.9375rem] font-semibold leading-tight">{c.title}</span>
                <span className="text-xs text-muted-foreground">{c.meta}</span>
              </Link>
              {c.kind === "plan" && c.addPlace && (
                <Link
                  href={`${c.href}#new-spot`}
                  className="inline-flex min-h-11 items-center rounded-full bg-sun/30 px-3 py-1 text-xs font-semibold leading-tight text-ink no-underline transition-colors duration-150 hover:bg-sun/50"
                >
                  <span className="line-clamp-2">Add {c.addPlace} to the map?</span>
                </Link>
              )}
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
