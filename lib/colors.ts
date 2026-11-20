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
export function readableOn(hex: string): "#FFFFFF" | "#0E3B4A" {
  const l = lum(hex);
  const white = 1.05 / (l + 0.05);
  const ink = (l + 0.05) / (lum("#0E3B4A") + 0.05);
  return white >= ink ? "#FFFFFF" : "#0E3B4A";
}

/** Free time, nobody to everyone: shell, then four steps of sea. */
export const HEAT_STEPS = ["#FFFDF7", "#E7F4F1", "#B5E3DE", "#5FC1C4", "#0C7C8D"];

/** Heatmap step 0-4 from the fraction of members free. */
export function heatStep(free: number, total: number): number {
  if (total <= 0 || free <= 0) return 0;
  if (free >= total) return 4;
  return Math.min(3, 1 + Math.floor((free / total) * 3));
}

/**
 * Text on coral. The plan says deep sea (#0E3B4A), which is 4.28:1 on coral, just under the 4.5:1 that small text
 * needs; this is the same colour a shade darker (4.59:1). Also the CSS token `--on-coral`.
 */
export const ON_CORAL = "#0C3643";

/**
 * The six colours a plan creator can choose. The database stores the key, never the hex. `solid` is the
 * confirmed fill and the proposed border and pill; `onSolid` is the text that goes on it (deep sea on coral,
 * white on the rest, never white on coral); `ink` is a proposed plan's title. The `brown` key is Palm now.
 */
export const PLAN_COLORS = {
  terracotta: { label: "Coral", solid: "#FF6B4A", onSolid: ON_CORAL, ink: "#8A2E17" },
  blue: { label: "Blue", solid: "#2F6FB3", onSolid: "#FFFFFF", ink: "#1E4A7A" },
  purple: { label: "Purple", solid: "#7A5BB1", onSolid: "#FFFFFF", ink: "#3F2C66" },
  rose: { label: "Rose", solid: "#C2456F", onSolid: "#FFFFFF", ink: "#7A2346" },
  indigo: { label: "Indigo", solid: "#3D4F8C", onSolid: "#FFFFFF", ink: "#252F57" },
  brown: { label: "Palm", solid: "#287A4C", onSolid: "#FFFFFF", ink: "#184A2E" },
} as const;

export type PlanColorKey = keyof typeof PLAN_COLORS;
export const PLAN_COLOR_KEYS = Object.keys(PLAN_COLORS) as PlanColorKey[];
export const DEFAULT_PLAN_COLOR: PlanColorKey = "terracotta";

/** A plan's palette entry, falling back to terracotta for anything unknown. */
export function planColor(key: string | null | undefined) {
  return PLAN_COLORS[(key as PlanColorKey) in PLAN_COLORS ? (key as PlanColorKey) : DEFAULT_PLAN_COLOR];
}
