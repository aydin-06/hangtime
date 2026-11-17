import Link from "next/link";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { planColor } from "@/lib/colors";
import type { MemberWithAvatar } from "@/lib/types";
import type { TripSummary } from "@/lib/data";
import { countdownPill, coverPlaceholder, goingText, notGoingText, statusChips, type Chip } from "@/lib/trip-summary";
import { fmtDay, fmtTimeShort } from "@/lib/time";
import { tripRange } from "@/lib/trips";
import { cn } from "@/lib/utils";

const CHIP_TONE: Record<Chip["tone"], string> = {
  good: "bg-[#E5F4E4]",
  bad: "bg-[#FBEBEB]",
  plain: "bg-white",
};

/** One upcoming trip: a large card, and the whole card opens the trip. */
export function TripCard({ s, members, now }: { s: TripSummary; members: Map<string, MemberWithAvatar>; now: Date }) {
  const { trip } = s;
  const pill = countdownPill(trip, now);
  const range = tripRange(trip);
  const ph = coverPlaceholder(trip.id);
  const faces = s.goingIds.slice(0, 4).map((id) => members.get(id)).filter((m): m is MemberWithAvatar => !!m);
  const next = s.nextPlan ? new Date(s.nextPlan.startsAt) : null;
  const chips = statusChips({ hasLodging: s.hasLodging, travelIn: s.travelIn, going: s.goingIds.length, ideas: s.ideas });

  return (
    <Link
      href={`/trips/${trip.slug}`}
      aria-label={`${trip.name}, ${range}, ${pill.toLowerCase()}`}
      className="flex flex-col overflow-hidden rounded-[18px] border border-line bg-surface text-ink no-underline shadow-[0_1px_2px_rgba(30,42,38,.06),0_8px_24px_rgba(30,42,38,.08)] transition-shadow duration-150 hover:text-ink hover:shadow-[0_2px_4px_rgba(30,42,38,.08),0_12px_28px_rgba(30,42,38,.12)]"
    >
      <div className="relative h-32" style={{ background: s.coverUrl ? undefined : ph.tone }}>
        {s.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.coverUrl} alt="" className="size-full object-cover" />
        ) : (
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-14" style={{ background: ph.tone2, clipPath: ph.shape }} />
        )}
        <span className="absolute left-3.5 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-ink">{pill}</span>
      </div>

      <div className="flex flex-col gap-2.5 px-4 pb-4 pt-3.5">
        <div className="flex items-end justify-between gap-2.5">
          <div className="min-w-0">
            <p className="font-display text-[26px] font-semibold leading-[1.05]">{trip.name}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {trip.destination ? `${trip.destination} · ` : ""}
              {range}
            </p>
          </div>
          <span aria-hidden className="text-[22px] text-muted-foreground">
            ›
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span aria-hidden className="flex">
            {faces.map((m, i) => (
              <span key={m.id} className={cn(i > 0 && "-ml-[7px]")}>
                <MemberAvatar name={m.display_name} color={m.color} size={26} ring src={m.avatarUrl} />
              </span>
            ))}
          </span>
          <span className="text-[13px] font-semibold">{goingText(s.goingIds.length)}</span>
          {s.notGoing > 0 && <span className="text-[13px] text-muted-foreground">{notGoingText(s.notGoing)}</span>}
        </div>

        {/* Plain text, not a link: the whole card is already one */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-[10px] bg-sand px-2.5 py-2 text-[13px]">
          {next && s.nextPlan ? (
            <>
              <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: planColor(s.nextPlan.color).solid }} />
              <span className="whitespace-nowrap font-semibold">Next meeting</span>
              <span className="text-muted-foreground">
                {fmtDay(next)} · {fmtTimeShort(next)}
              </span>
            </>
          ) : (
            <>
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-muted-foreground/40" />
              <span className="whitespace-nowrap font-semibold">No meeting yet</span>
              <span className="text-muted-foreground">Schedule one from the trip</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <span key={c.text} className={cn("rounded-full border border-line px-2.5 py-1 text-xs font-semibold", CHIP_TONE[c.tone])}>
              {c.text}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}
