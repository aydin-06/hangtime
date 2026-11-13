/** Pick white or ink text for a background colour, by WCAG contrast. */
export function readableOn(hex: string): "#FFFFFF" | "#1E2A26" {
  const lum = (h: string) => {
    const n = parseInt(h.replace("#", ""), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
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
