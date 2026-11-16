// What a pending trip change would do, for the review queue and for the proposer's own view.
import { fmtDateKey } from "@/lib/time";
import { fmtLocal, hasClockTime } from "@/lib/trip-format";
import type { TripChangeRequest, TripItem } from "@/lib/types";

export type FieldChange = { label: string; before: string | null; after: string | null };

export type TripFields = {
  name: string;
  destination: string | null;
  start_date: string;
  end_date: string;
  timezone: string;
  summary: string | null;
};

const TRIP_LABELS: Record<string, string> = {
  name: "Name",
  destination: "Destination",
  start_date: "Start date",
  end_date: "End date",
  timezone: "Time zone",
  summary: "About",
};
const ITEM_LABELS: Record<string, string> = {
  kind: "Section",
  title: "Title",
  location: "Where",
  starts_at: "Starts",
  ends_at: "Ends",
  url: "Link",
  body: "Notes",
  sort: "Order",
};
const KIND_NAMES: Record<string, string> = { lodging: "Where we're staying", itinerary: "Itinerary", info: "Good to know" };

/** A value as people read it, or null for empty. Trip times stay in the trip's own clock. */
export function showValue(field: string, value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const v = String(value);
  if (field === "starts_at" || field === "ends_at") {
    return hasClockTime(v) ? fmtLocal(v, "EEE MMM d, h:mm a") : fmtLocal(v, "EEE MMM d");
  }
  if (field === "start_date" || field === "end_date") return fmtDateKey(v.slice(0, 10), "EEE MMM d, yyyy");
  if (field === "kind") return KIND_NAMES[v] ?? v;
  return v;
}

export type ChangeView = {
  heading: string; // "Change the trip details", "Add to Itinerary: Beach day", ...
  kind: "trip" | "create" | "update" | "delete";
  changes: FieldChange[];
  gone: boolean; // an update or delete whose item no longer exists
};

/**
 * Describes a request against the CURRENT state. For an update only fields that still differ are
 * listed, so two pending edits to one item always compare against what the item says now.
 */
export function describeChange(
  req: Pick<TripChangeRequest, "target" | "action" | "payload">,
  current: { trip: TripFields; item: TripItem | null },
): ChangeView {
  if (req.target === "trip") {
    const changes: FieldChange[] = [];
    for (const [field, label] of Object.entries(TRIP_LABELS)) {
      if (!(field in req.payload)) continue;
      const before = showValue(field, (current.trip as Record<string, unknown>)[field]);
      const after = showValue(field, req.payload[field]);
      if (before !== after) changes.push({ label, before, after });
    }
    return { heading: "Change the trip details", kind: "trip", changes, gone: false };
  }

  const item = current.item;
  if (req.action === "create") {
    const kind = showValue("kind", req.payload.kind) ?? "Trip details";
    const changes = Object.entries(ITEM_LABELS)
      .filter(([f]) => f !== "kind" && f !== "sort" && req.payload[f] !== undefined && req.payload[f] !== null && req.payload[f] !== "")
      .map(([f, label]) => ({ label, before: null, after: showValue(f, req.payload[f]) }));
    return { heading: `Add to ${kind}: ${req.payload.title ?? ""}`.trim(), kind: "create", changes, gone: false };
  }

  if (!item) {
    return { heading: req.action === "delete" ? "Remove an item" : "Change an item", kind: req.action, changes: [], gone: true };
  }

  if (req.action === "delete") {
    const changes = Object.entries(ITEM_LABELS)
      .filter(([f]) => f !== "kind" && f !== "sort" && (item as Record<string, unknown>)[f])
      .map(([f, label]) => ({ label, before: showValue(f, (item as Record<string, unknown>)[f]), after: null }));
    return { heading: `Remove from ${showValue("kind", item.kind)}: ${item.title}`, kind: "delete", changes, gone: false };
  }

  const changes: FieldChange[] = [];
  for (const [field, label] of Object.entries(ITEM_LABELS)) {
    if (!(field in req.payload)) continue;
    const before = showValue(field, (item as Record<string, unknown>)[field]);
    const after = showValue(field, req.payload[field]);
    if (before !== after) changes.push({ label, before, after });
  }
  return { heading: `Change ${showValue("kind", item.kind)}: ${item.title}`, kind: "update", changes, gone: false };
}

/** Only the fields that changed, as a payload for an update. Empty strings become null. */
export function changedFields<T extends Record<string, string | null>>(original: T, next: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T)[]) {
    const a = (original[key] ?? "") || null;
    const b = (next[key] ?? "") || null;
    if (a !== b) out[key] = (b as T[keyof T]) ?? (null as T[keyof T]);
  }
  return out;
}
