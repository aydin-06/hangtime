import Link from "next/link";
import type { TripSummary } from "@/lib/data";
import { archivedMeta, coverPlaceholder, scrapbookLink } from "@/lib/trip-summary";

/**
 * Past trips in one sand-coloured box. A row does not open the trip; its one link goes to the trip's
 * scrapbook posts (or to adding one). Trip planners also get "Open", to edit or restore a past trip.
 */
export function ArchivedTrips({ rows, planner }: { rows: TripSummary[]; planner: boolean }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="archived-heading" className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 id="archived-heading" className="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          Archived
        </h2>
        <p className="text-[13px] text-muted-foreground">
          {rows.length} past {rows.length === 1 ? "trip" : "trips"}
        </p>
      </div>
      <ul className="rounded-2xl bg-sand p-1">
        {rows.map((s) => {
          const link = scrapbookLink(s.trip.slug, s.posts);
          const ph = coverPlaceholder(s.trip.id);
          return (
            <li key={s.trip.id} className="flex min-h-14 items-center gap-3 px-2.5 py-1.5">
              <div
                aria-hidden
                className="size-11 shrink-0 overflow-hidden rounded-[10px] [filter:grayscale(.5)]"
                style={{ background: ph.tone }}
              >
                {s.thumbUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.thumbUrl} alt="" className="size-full object-cover" />
                )}
              </div>
              <div className="min-w-0 grow">
                <p className="truncate text-[15px] font-semibold">{s.trip.name}</p>
                <p className="text-[13px] text-muted-foreground">{archivedMeta(s.trip, s.goingIds.length)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Link href={link.href} className="inline-flex min-h-11 items-center whitespace-nowrap px-1 text-[13px] font-semibold text-cypress underline-offset-4 hover:underline">
                  {link.label}
                </Link>
                {planner && (
                  <Link
                    href={`/trips/${s.trip.slug}`}
                    aria-label={`Open ${s.trip.name}`}
                    className="inline-flex min-h-11 items-center whitespace-nowrap px-1 text-xs font-semibold text-muted-foreground underline-offset-4 hover:text-ink hover:underline"
                  >
                    Open
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
