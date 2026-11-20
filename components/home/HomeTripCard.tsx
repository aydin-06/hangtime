import Link from "next/link";
import { MountainScene } from "@/components/trips/MountainScene";
import { Patch } from "@/components/ui/Patch";
import type { TripSummary } from "@/lib/data";
import { tripRange, tripStatus } from "@/lib/trips";

/** "Tahoe in 50 days", "Tahoe is on now", "Tahoe starts today". */
export function tripHeadline(name: string, status: "upcoming" | "ongoing" | "past", daysAway: number): string {
  if (status === "ongoing") return `${name} is on now`;
  if (daysAway <= 0) return `${name} starts today`;
  return `${name} in ${daysAway} ${daysAway === 1 ? "day" : "days"}`;
}

/**
 * The next trip: its cover photo (or the drawn mountain scene), a deep-sea outline, a teal offset shadow, a navy fade with
 * the headline, and a camp patch with the trip's name over its year. The whole card opens the trip.
 */
export function HomeTripCard({ s, daysAway, now }: { s: TripSummary; daysAway: number; now: Date }) {
  const { trip } = s;
  const status = tripStatus(trip, now);
  const year = trip.start_date.slice(0, 4);
  const range = tripRange(trip);
  return (
    <Link
      href={`/trips/${trip.slug}`}
      aria-label={`${tripHeadline(trip.name, status, daysAway)}, ${range}, ${s.goingIds.length} going`}
      className="relative block h-[156px] overflow-hidden rounded-[14px] border-2 border-ink text-white no-underline shadow-[3px_3px_0_var(--cypress)] hover:text-white"
    >
      <div className="absolute inset-0">
        {s.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.coverUrl} alt="" className="size-full object-cover" />
        ) : (
          <MountainScene />
        )}
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 to-transparent px-3.5 pb-3 pt-8">
        <p className="font-display text-[1.375rem] font-semibold leading-tight">{tripHeadline(trip.name, status, daysAway)}</p>
        <p className="text-[0.8125rem] font-bold">
          {range} · {s.goingIds.length} going
        </p>
      </div>
      <Patch top={trip.name} bottom={year} className="absolute right-3 top-3" />
    </Link>
  );
}
