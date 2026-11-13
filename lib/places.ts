import { ptDow, ptMinutes, minutesLabel } from "./time";
import type { Hours, Place, PlaceCategory } from "./types";

export const CATEGORIES: {
  value: PlaceCategory;
  label: string;
  color: string;
  icon: string; // lucide-react icon name, resolved in components/map/icons.tsx
}[] = [
  { value: "food", label: "Food", color: "#D9673F", icon: "Utensils" },
  { value: "coffee", label: "Coffee", color: "#A67C52", icon: "Coffee" },
  { value: "study", label: "Study", color: "#4B7BB5", icon: "BookOpen" },
  { value: "outdoors", label: "Outdoors", color: "#6C8F3C", icon: "Trees" },
  { value: "sports", label: "Sports", color: "#2F5D50", icon: "Dumbbell" },
  { value: "games", label: "Games", color: "#8C5FA8", icon: "Gamepad2" },
  { value: "late_night", label: "Late night", color: "#3D4F8C", icon: "Moon" },
  { value: "other", label: "Other", color: "#67716C", icon: "MapPin" },
];

export const CATEGORY_BY_VALUE = Object.fromEntries(
  CATEGORIES.map((c) => [c.value, c]),
) as Record<PlaceCategory, (typeof CATEGORIES)[number]>;

/** Is the place open at this instant (Pacific)? Null hours = always open. */
export function isOpenAt(hours: Hours, at: Date): boolean {
  if (!hours) return true;
  const ranges = hours[String(ptDow(at))] ?? [];
  const m = ptMinutes(at);
  return ranges.some(([a, b]) => a <= m && m < b);
}

/** Open for the whole span [start, end)? Checked every 15 minutes. */
export function isOpenDuring(hours: Hours, start: Date, end: Date): boolean {
  if (!hours) return true;
  const step = 15 * 60_000;
  for (let t = start.getTime(); t < end.getTime(); t += step) {
    if (!isOpenAt(hours, new Date(t))) return false;
  }
  return true;
}

/** "Always open", "Open 8 AM–10 PM today", or "Closed today". */
export function todayHoursLabel(hours: Hours, at = new Date()): string {
  if (!hours) return "Always open";
  const ranges = hours[String(ptDow(at))] ?? [];
  if (ranges.length === 0) return "Closed today";
  return `Open ${ranges
    .map(([a, b]) => `${minutesLabel(a)}–${minutesLabel(b)}`)
    .join(", ")} today`;
}

export function groupSizeLabel(p: Pick<Place, "min_group" | "max_group">): string {
  if (p.max_group == null) return `${p.min_group}+ people`;
  if (p.min_group === p.max_group) return `${p.min_group} people`;
  return `${p.min_group}–${p.max_group} people`;
}

/** Does the place suit a group of this size? */
export function fitsGroup(
  p: Pick<Place, "min_group" | "max_group">,
  size: number,
): boolean {
  return size >= p.min_group && (p.max_group == null || size <= p.max_group);
}
