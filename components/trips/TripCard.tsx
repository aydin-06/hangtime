import Link from "next/link";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { MountainScene } from "@/components/trips/MountainScene";
import { Patch } from "@/components/ui/Patch";
import { planColor } from "@/lib/colors";
import type { MemberWithAvatar } from "@/lib/types";
import type { TripSummary } from "@/lib/data";
import { countdownPill, goingText, notGoingText, statusChips, type Chip } from "@/lib/trip-summary";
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
  const faces = s.goingIds.slice(0, 4).map((id) => members.get(id)).filter((m): m is MemberWithAvatar => !!m);
  const next = s.nextPlan ? new Date(s.nextPlan.startsAt) : null;
  const chips = statusChips({ hasLodging: s.hasLodging, travelIn: s.travelIn, going: s.goingIds.length, ideas: s.ideas });

  return (
    <Link
      href={`/trips/${trip.slug}`}
      aria-label={`${trip.name}, ${range}, ${pill.toLowerCase()}`}
      className="flex flex-col overflow-hidden rounded-[14px] border-2 border-ink bg-surface text-ink no-underline shadow-[3px_3px_0_var(--cypress)] transition-transform duration-100 hover:text-ink active:translate-x-px active:translate-y-px motion-reduce:transition-none"
    >
      <div className="relative h-32 border-b-2 border-ink">
        {s.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.coverUrl} alt="" className="size-full object-cover" />
        ) : (
          <MountainScene id={`trip-sky-${trip.id}`} />
        )}
        <span className="absolute left-3.5 top-3 rounded-full border-2 border-ink bg-surface px-2.5 py-0.5 font-display text-xs font-semibold text-ink">{pill}</span>
        <Patch top={trip.name} bottom={trip.start_date.slice(0, 4)} className="absolute right-3 top-3" />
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
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-[10px] border-2 border-line bg-sand px-2.5 py-2 text-[13px]">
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
