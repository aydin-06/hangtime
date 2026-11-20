import Link from "next/link";
import { formatInTimeZone } from "date-fns-tz";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { WaveMark } from "@/components/ui/WaveMark";
import { planColor } from "@/lib/colors";
import { needsPlacePrompt } from "@/lib/plan-place";
import { TZ, fmtTimeShort, ptDateKey } from "@/lib/time";
import type { MemberWithAvatar, Place, PlanWithRsvps } from "@/lib/types";

export type TicketFace = { id: string; name: string; color: string; avatarUrl: string | null };

export type ComingUpCard = {
  key: string;
  href: string;
  weekday: string; // "SAT"
  day: string; // "21"
  color: { solid: string; onSolid: string };
  title: string;
  pill: string; // "6 in", or "2 of 4" while a plan is still proposed
  meta: string; // "9 PM · Boba Guys"
  faces: TicketFace[];
  sortKey: string;
  addPlace?: string;
};

/**
 * Plans (proposed or confirmed, next 30 days) as tickets, soonest first, at most 8. For the person who made a
 * confirmed plan with a typed-in location they haven't dealt with yet, the ticket carries that place
 * (`addPlace`) so Home can offer "Add {place} to the map?" (no search here, so Home never waits on it).
 * Trips have their own card on Home.
 */
export function buildComingUp(
  plans: PlanWithRsvps[],
  lookups: { places: Pick<Place, "id" | "name">[]; members: MemberWithAvatar[] },
  now = new Date(),
  meId?: string,
): ComingUpCard[] {
  const placeName = new Map(lookups.places.map((p) => [p.id, p.name]));
  const memberById = new Map(lookups.members.map((m) => [m.id, m]));
  const cards: ComingUpCard[] = [];

  for (const p of plans) {
    if (p.status === "cancelled") continue;
    const start = new Date(p.starts_at);
    const end = new Date(p.ends_at);
    const within30 = start.getTime() <= now.getTime() + 30 * 24 * 3600 * 1000;
    if (end.getTime() < now.getTime() || !within30) continue;
    const goingIds = p.rsvps.filter((r) => r.response === "in").map((r) => r.user_id);
    const confirmed = p.status === "confirmed";
    const where = (p.place_id ? placeName.get(p.place_id) : null) ?? p.custom_location ?? "";
    const c = planColor(p.color);
    cards.push({
      key: `plan-${p.id}`,
      href: `/plans/${p.id}`,
      weekday: formatInTimeZone(start, TZ, "EEE").toUpperCase(),
      day: formatInTimeZone(start, TZ, "d"),
      color: { solid: c.solid, onSolid: c.onSolid },
      title: p.title,
      pill: confirmed ? `${goingIds.length} in` : `${goingIds.length} of ${p.min_in}`,
      meta: [fmtTimeShort(start), where].filter(Boolean).join(" · "),
      faces: goingIds
        .map((id) => memberById.get(id))
        .filter((m): m is MemberWithAvatar => !!m)
        .slice(0, 5)
        .map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl })),
      sortKey: `${ptDateKey(start)}a${start.toISOString()}`,
      addPlace: meId && needsPlacePrompt(p, meId) ? (p.custom_location ?? "").trim() : undefined,
    });
  }
  return cards.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(0, 8);
}

/** One plan as a ticket: a stub in the plan's colour, a tear line, then the title, who is in, when and where. The whole ticket is one link. */
function Ticket({ c }: { c: ComingUpCard }) {
  return (
    <Link
      href={c.href}
      className="flex overflow-hidden rounded-[14px] border-2 border-ink bg-surface text-ink no-underline shadow-[0_3px_0_var(--line)] transition-transform duration-100 hover:text-ink active:translate-y-px motion-reduce:transition-none"
    >
      <span className="flex w-[62px] shrink-0 flex-col items-center justify-center leading-none" style={{ background: c.color.solid, color: c.color.onSolid }}>
        <span className="font-display text-xs font-semibold tracking-[0.12em]">{c.weekday}</span>
        <span className="mt-0.5 font-display text-[1.625rem] font-bold">{c.day}</span>
      </span>
      <span aria-hidden className="my-1.5 w-0 border-l-2 border-dashed border-ink" />
      <span className="flex min-w-0 flex-1 flex-col gap-[5px] py-[11px] pl-3.5 pr-3">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate font-display text-lg font-semibold leading-tight">{c.title}</span>
          <span className="inline-flex h-[26px] shrink-0 items-center rounded-full bg-[#E7F4F1] px-2.5 text-xs font-extrabold text-[#0B6E7E]">{c.pill}</span>
        </span>
        <span className="truncate text-[0.8125rem] font-semibold text-muted-foreground">{c.meta}</span>
        {c.faces.length > 0 && (
          <span aria-hidden className="flex">
            {c.faces.map((f, i) => (
              <span key={f.id} className={i > 0 ? "-ml-[7px]" : ""}>
                <MemberAvatar name={f.name} color={f.color} size={24} ring src={f.avatarUrl} />
              </span>
            ))}
          </span>
        )}
      </span>
    </Link>
  );
}

export function ComingUp({ cards }: { cards: ComingUpCard[] }) {
  return (
    <section aria-labelledby="coming-up" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id="coming-up" className="section-label">
          Coming up <WaveMark />
        </h2>
        <Link href="/schedule" className="inline-flex min-h-11 items-center text-sm font-bold text-terracotta-deep no-underline hover:underline">
          See all
        </Link>
      </div>
      {cards.length === 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-[14px] border-2 border-ink bg-surface p-4 shadow-[0_3px_0_var(--line)]">
          <span className="font-display text-lg font-semibold leading-tight">Nothing coming up yet</span>
          <Link href="/plans/new" className="inline-flex min-h-11 items-center text-sm font-bold text-terracotta-deep underline-offset-4 hover:underline">
            Make a plan
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {cards.map((c) => (
            <li key={c.key} className="flex flex-col gap-1.5">
              <Ticket c={c} />
              {c.addPlace && (
                <Link
                  href={`${c.href}#new-spot`}
                  className="inline-flex min-h-11 items-center self-start rounded-full bg-sun/30 px-3 py-1 text-xs font-bold leading-tight text-ink no-underline transition-colors duration-150 hover:bg-sun/50 hover:text-ink"
                >
                  <span className="line-clamp-2">Add {c.addPlace} to the map?</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
