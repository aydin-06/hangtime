const lum = (h: string) => {
  const n = parseInt(h.replace("#", ""), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};

/** WCAG contrast ratio between two hex colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Pick white or ink text for a background colour, by WCAG contrast. */
export function readableOn(hex: string): "#FFFFFF" | "#1E2A26" {
  const l = lum(hex);
  const white = 1.05 / (l + 0.05);
  const ink = (l + 0.05) / (lum("#1E2A26") + 0.05);
  return white >= ink ? "#FFFFFF" : "#1E2A26";
}

export const HEAT_STEPS = ["#F3ECDF", "#D5E0D2", "#A9C4B4", "#6E9A88", "#2F5D50"];

/** Heatmap step 0-4 from the fraction of members free. */
export function heatStep(free: number, total: number): number {
  if (total <= 0 || free <= 0) return 0;
  if (free >= total) return 4;
  return Math.min(3, 1 + Math.floor((free / total) * 3));
}

/**
 * The six colours a plan creator can choose. The database stores the key, never the hex. None is
 * green, so a plan never blends into free time. White text passes 4.5:1 on every `solid`.
 * `solid` is the confirmed fill and the proposed border and pill; `ink` is a proposed plan's title.
 */
export const PLAN_COLORS = {
  terracotta: { label: "Terracotta", solid: "#C2552D", ink: "#6E2B12" },
  blue: { label: "Blue", solid: "#3F6BA3", ink: "#2C4A70" },
  purple: { label: "Purple", solid: "#8C5FA8", ink: "#3F2752" },
  rose: { label: "Rose", solid: "#B04468", ink: "#7A2E48" },
  indigo: { label: "Indigo", solid: "#3D4F8C", ink: "#252F57" },
  brown: { label: "Brown", solid: "#8A6238", ink: "#4F3719" },
} as const;

export type PlanColorKey = keyof typeof PLAN_COLORS;
export const PLAN_COLOR_KEYS = Object.keys(PLAN_COLORS) as PlanColorKey[];
export const DEFAULT_PLAN_COLOR: PlanColorKey = "terracotta";

/** A plan's palette entry, falling back to terracotta for anything unknown. */
export function planColor(key: string | null | undefined) {
  return PLAN_COLORS[(key as PlanColorKey) in PLAN_COLORS ? (key as PlanColorKey) : DEFAULT_PLAN_COLOR];
}
