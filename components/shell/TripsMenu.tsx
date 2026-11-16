"use client";

import Link from "next/link";
import { ClipboardCheck, Plus } from "lucide-react";
import type { TripMenuItem, TripsMenuData } from "@/lib/data";

function TripRow({ t, onNavigate }: { t: TripMenuItem; onNavigate?: () => void }) {
  return (
    <li>
      <Link
        href={`/trips/${t.slug}`}
        onClick={onNavigate}
        className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 py-1.5 transition-colors duration-150 hover:bg-sand"
      >
        <span className="min-w-0">
          <span className="block truncate font-semibold">{t.name}</span>
          <span className="block text-xs text-muted-foreground">{t.range}</span>
        </span>
        <span className="shrink-0 rounded-full bg-sand px-2.5 py-1 text-xs font-semibold">{t.countdown}</span>
      </Link>
    </li>
  );
}

/**
 * The Trips menu body, shared by the phone bottom sheet and the desktop sidebar:
 * upcoming trips soonest first, a collapsed "Past trips" group, and the planner shortcuts.
 */
export function TripsList({
  trips,
  isTripPlanner,
  onNavigate,
}: {
  trips: TripsMenuData;
  isTripPlanner: boolean;
  onNavigate?: () => void;
}) {
  return (
    <div className="space-y-2">
      {trips.upcoming.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">No trips coming up.</p>
      ) : (
        <ul className="space-y-0.5">
          {trips.upcoming.map((t) => (
            <TripRow key={t.slug} t={t} onNavigate={onNavigate} />
          ))}
        </ul>
      )}

      {trips.past.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
            <span className="transition-transform duration-150 group-open:rotate-90" aria-hidden>
              ›
            </span>
            Past trips ({trips.past.length})
          </summary>
          <ul className="space-y-0.5">
            {trips.past.map((t) => (
              <TripRow key={t.slug} t={t} onNavigate={onNavigate} />
            ))}
          </ul>
        </details>
      )}

      {isTripPlanner && (
        <ul className="space-y-0.5 border-t border-line pt-2">
          <li>
            <Link
              href="/trips/new"
              onClick={onNavigate}
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-sand"
            >
              <Plus className="size-4" aria-hidden /> New trip
            </Link>
          </li>
          <li>
            <Link
              href="/trips/review"
              onClick={onNavigate}
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-sand"
            >
              <ClipboardCheck className="size-4" aria-hidden /> Review edits
              {trips.pending > 0 && (
                <span
                  aria-label={`${trips.pending} waiting`}
                  className="ml-auto rounded-full bg-terracotta-deep px-2 text-xs font-semibold text-white"
                >
                  {trips.pending}
                </span>
              )}
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
}
