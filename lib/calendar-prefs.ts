// The group calendar's remembered choices and slider rules. Pure, so they can be tested.
// Spec: Group Calendar Redesign Build Plan, section 7.

export const PREFS_KEY = "hangtime.groupCalendar";

export type CalendarMode = "week" | "day";

export type CalendarPrefs = {
  free: boolean; // show free time
  confirmed: boolean; // show confirmed plans
  proposed: boolean; // show proposed plans
  minFree: number | null; // slider value; null = never moved, so use the default
  mode: CalendarMode;
};

export const DEFAULT_PREFS: CalendarPrefs = { free: true, confirmed: true, proposed: true, minFree: null, mode: "week" };

/** Reads what was saved, falling back to the defaults for anything missing or invalid. */
export function parsePrefs(raw: string | null | undefined): CalendarPrefs {
  if (!raw) return DEFAULT_PREFS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_PREFS;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return DEFAULT_PREFS;
  const d = data as Record<string, unknown>;
  const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  return {
    free: bool(d.free, DEFAULT_PREFS.free),
    confirmed: bool(d.confirmed, DEFAULT_PREFS.confirmed),
    proposed: bool(d.proposed, DEFAULT_PREFS.proposed),
    minFree: typeof d.minFree === "number" && Number.isInteger(d.minFree) && d.minFree >= 1 && d.minFree <= 500 ? d.minFree : null,
    mode: d.mode === "day" ? "day" : "week",
  };
}

/** Half of the included people, rounded up (and at least 1). */
export function defaultMinFree(included: number): number {
  return Math.max(1, Math.ceil(included / 2));
}

/**
 * The slider's value for this many included people. Never moved means the default; a saved value
 * is lowered to the group's size if the People filter has shrunk the group below it.
 */
export function effectiveMinFree(stored: number | null, included: number): number {
  const max = Math.max(1, included);
  return stored === null ? defaultMinFree(included) : Math.min(max, Math.max(1, stored));
}

/** "5+ free", or "Everyone" at the top of the range. */
export function sliderLabel(value: number, included: number): string {
  return included >= 1 && value >= included ? "Everyone" : `${value}+ free`;
}

/** A free tile stays in place but quiet when fewer people than the slider's value are free. */
export function isFaded(free: number, minFree: number): boolean {
  return free < minFree;
}

/** "People" when everyone is included, "People (4)" when limited. */
export function peopleLabel(selected: number, total: number): string {
  return selected > 0 && selected < total ? `People (${selected})` : "People";
}

export type PlanFilters = Pick<CalendarPrefs, "confirmed" | "proposed">;

/** Plans visible under the current filters. A hidden type's plans are not drawn and stop hiding free time. */
export function visiblePlansFor<T extends { status: "proposed" | "confirmed" }>(plans: T[], f: PlanFilters): T[] {
  return plans.filter((p) => (p.status === "confirmed" ? f.confirmed : f.proposed));
}

/** With every layer off there is nothing to draw. */
export function everythingHidden(p: Pick<CalendarPrefs, "free" | "confirmed" | "proposed">): boolean {
  return !p.free && !p.confirmed && !p.proposed;
}
