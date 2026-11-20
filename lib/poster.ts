/** A repeating wave band from `y` down to the bottom, as one SVG path across `w` (used by the poster header and strips). */
export function wavePath(w: number, h: number, y: number, amp: number, period: number): string {
  const half = period / 2;
  let d = `M0 ${y} Q${period / 4} ${y - amp} ${half} ${y}`;
  for (let x = half; x < w; x += half) d += ` T${x + half} ${y}`;
  return `${d} V${h} H0z`;
}
