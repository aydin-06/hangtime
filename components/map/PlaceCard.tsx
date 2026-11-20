"use client";

import Link from "next/link";
import { Pencil, X } from "lucide-react";
import { starSvg } from "@/components/map/icons";
import { Button } from "@/components/ui/button";
import { CATEGORY_BY_VALUE, placeCategories, todayHoursLabel } from "@/lib/places";
import { hangLine, MEDAL_COLORS, medalChipText, type PlaceRank } from "@/lib/places-rank";
import type { Place } from "@/lib/types";

function groupText(p: Pick<Place, "min_group" | "max_group">) {
  if (p.max_group == null) return `good for ${p.min_group}+`;
  if (p.min_group === p.max_group) return `good for ${p.min_group}`;
  return `good for ${p.min_group} to ${p.max_group}`;
}

export function PlaceCard({
  place,
  canEdit,
  walk,
  rank,
  onClose,
  onEdit,
}: {
  place: Place;
  /** This place's hang count and medal over the last 3 months, if it has any hangs. */
  rank?: PlaceRank | null;
  canEdit: boolean;
  /** Estimated walk from the viewer's home pin, if they have one. */
  walk: number | null;
  onClose: () => void;
  onEdit: () => void;
}) {
  const cats = placeCategories(place); // main first
  const hours = todayHoursLabel(place.hours);
  const chip = medalChipText(rank);
  return (
    <div
      className="flex flex-col gap-2.5 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4 shadow-[0_8px_24px_rgba(30,42,38,.14)]"
      role="dialog"
      aria-label={place.name}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="font-display text-xl leading-tight">{place.name}</h3>
          <ul aria-label="Categories" className="flex flex-wrap gap-1.5 pt-0.5">
            {cats.map((c) => (
              <li key={c} className="rounded-full bg-sand px-2 py-0.5 text-xs font-semibold text-ink">
                {CATEGORY_BY_VALUE[c].label}
              </li>
            ))}
          </ul>
          <p className="text-[0.8125rem] font-semibold">{hangLine(rank)}</p>
          {chip && rank?.medal && (
            <p
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold text-ink"
              style={{ background: `color-mix(in srgb, ${MEDAL_COLORS[rank.medal]} 28%, white)` }}
            >
              <span aria-hidden dangerouslySetInnerHTML={{ __html: starSvg(13) }} className="flex" />
              {chip}
            </p>
          )}
          <p className="text-[0.8125rem] text-muted-foreground">
            {place.indoor ? "Indoor" : "Outdoor"} · {groupText(place)} · {hours === "Always open" ? "always open" : hours}
          </p>
        </div>
        {walk != null && (
          <span className="whitespace-nowrap rounded-full bg-sand px-2.5 py-1 text-xs font-semibold">
            about {walk} min walk
          </span>
        )}
        <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close place details">
          <X />
        </Button>
      </div>

      {place.description && <p className="text-sm leading-snug">{place.description}</p>}

      <Button asChild size="default" className="w-full">
        <Link href={`/plans/new?place=${place.id}`}>Plan something here</Link>
      </Button>
      {canEdit && (
        <Button type="button" variant="outline" onClick={onEdit} className="w-full">
          <Pencil /> Edit
        </Button>
      )}
    </div>
  );
}
