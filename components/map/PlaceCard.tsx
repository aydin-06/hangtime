"use client";

import Link from "next/link";
import { Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORY_BY_VALUE, placeCategories, todayHoursLabel } from "@/lib/places";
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
  onClose,
  onEdit,
}: {
  place: Place;
  canEdit: boolean;
  /** Estimated walk from the viewer's home pin, if they have one. */
  walk: number | null;
  onClose: () => void;
  onEdit: () => void;
}) {
  const cats = placeCategories(place); // main first
  const hours = todayHoursLabel(place.hours);
  return (
    <div
      className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-4 shadow-[0_8px_24px_rgba(30,42,38,.14)]"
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
