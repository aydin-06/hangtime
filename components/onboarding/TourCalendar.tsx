import { DAY_NAMES, GRID_END_MIN, GRID_START_MIN } from "@/lib/time";
import { PLAN_COLORS } from "@/lib/colors";
import { cn } from "@/lib/utils";

/**
 * A small drawn Plan tab for the tour: an illustration built from sample data (not the live calendar), so it always
 * looks as it should. Same colours as the real calendar: free time in four greens, faces with a +N chip, solid
 * plans with a shadow, and dashed purple proposals on a hatched background.
 */

const SPAN = GRID_END_MIN - GRID_START_MIN;
const GREENS = ["#E7F4F1", "#B5E3DE", "#5FC1C4", "#0C7C8D"] as const;
const FACES = ["#FF6B4A", "#6C8F3C", "#4B7BB5", "#8C5FA8", "#C2577A", "#5FA39A"];
const H = 15; // hour label rows: 9a, 12p, 3p, 6p, 9p
const HOURS = [
  { at: 540, t: "9a" },
  { at: 720, t: "12p" },
  { at: 900, t: "3p" },
  { at: 1080, t: "6p" },
  { at: 1260, t: "9p" },
];

type Free = { d: number; s: number; e: number; step: 0 | 1 | 2 | 3; faces?: number; more?: number };
type Plan = { d: number; s: number; e: number; color: keyof typeof PLAN_COLORS; title?: string; proposed?: boolean };

// Mon 0 .. Sun 6; minutes after midnight.
export const FREE: Free[] = [
  { d: 0, s: 660, e: 750, step: 1, faces: 2, more: 2 },
  { d: 0, s: 1020, e: 1140, step: 2, faces: 2, more: 4 },
  { d: 0, s: 1170, e: 1320, step: 3, faces: 2, more: 4 },
  { d: 1, s: 720, e: 780, step: 0 },
  { d: 1, s: 840, e: 1020, step: 0, faces: 2, more: 1 },
  { d: 1, s: 1080, e: 1260, step: 2, faces: 2, more: 4 },
  { d: 2, s: 600, e: 720, step: 1, faces: 2, more: 2 },
  { d: 2, s: 780, e: 960, step: 2, faces: 2, more: 3 },
  { d: 2, s: 1080, e: 1260, step: 2, faces: 2, more: 5 },
  { d: 3, s: 540, e: 600, step: 0, faces: 2 },
  { d: 3, s: 900, e: 1020, step: 2, faces: 2, more: 4 },
  { d: 3, s: 1140, e: 1260, step: 1, faces: 2, more: 1 },
  { d: 4, s: 540, e: 600, step: 0, faces: 2, more: 1 },
  { d: 4, s: 660, e: 840, step: 1, faces: 2, more: 3 },
  { d: 4, s: 960, e: 1440, step: 3, faces: 2, more: 7 },
  { d: 5, s: 540, e: 780, step: 2, faces: 2, more: 3 },
  { d: 5, s: 1200, e: 1320, step: 2, faces: 2, more: 4 },
  { d: 6, s: 600, e: 900, step: 2, faces: 2, more: 4 },
  { d: 6, s: 960, e: 1140, step: 1, faces: 2, more: 4 },
  { d: 6, s: 1170, e: 1320, step: 1, faces: 2, more: 3 },
];
export const PLANS: Plan[] = [
  { d: 5, s: 1020, e: 1170, color: "terracotta", title: "Friendsgiving" },
  { d: 2, s: 1110, e: 1170, color: "blue", title: "Tahoe call" },
  { d: 3, s: 1080, e: 1170, color: "purple", title: "Dinner?", proposed: true },
];

const pct = (m: number) => `${((m - GRID_START_MIN) / SPAN) * 100}%`;

function Faces({ n, more }: { n: number; more?: number }) {
  return (
    <span className="flex items-center">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="-mr-[3px] size-[9px] rounded-full border border-white" style={{ background: FACES[(i + 1) % FACES.length] }} />
      ))}
      {more ? <span className="ml-1 rounded-full bg-white/90 px-[3px] text-[6px] font-bold leading-[9px] text-ink">+{more}</span> : null}
    </span>
  );
}

export type TourMarker = { n: number; d: number; at: number };

/** Position a marker over a block: day column d, minute `at`. */
function Marker({ n, d, at }: TourMarker) {
  return (
    <span
      className="absolute z-20 flex size-[18px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-sun text-[10px] font-bold text-ink shadow"
      style={{ left: `calc(${((d + 0.5) / 7) * 100}%)`, top: pct(at) }}
    >
      {n}
    </span>
  );
}

export function TourCalendar({
  markers = [],
  dim = false,
  ringFree,
  ringNewPlan = false,
  className,
  children,
}: {
  markers?: TourMarker[];
  /** Dim the whole picture (the sheet or form on top is the point). */
  dim?: boolean;
  /** Ring one free block in sun, with a soft pulsing tap mark. */
  ringFree?: { d: number; s: number; e: number };
  ringNewPlan?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-[22px] bg-white shadow-[0_8px_24px_rgba(30,42,38,.16)]", className)}>
      <div className={cn("p-3", dim && "brightness-[.82] saturate-[.8]")}>
        <div className="mb-2 flex items-center justify-between">
          <span className="font-display text-xl">Plan</span>
          <span className={cn("rounded-full bg-cypress px-3 py-1.5 text-[11px] font-semibold text-white", ringNewPlan && "ring-[3px] ring-sun ring-offset-1 ring-offset-white")}>+ New plan</span>
        </div>
        <div className="grid grid-cols-[1.4rem_repeat(7,minmax(0,1fr))] gap-x-[3px]">
          <span />
          {DAY_NAMES.map((d, i) => (
            <span key={d} className="pb-1 text-center text-[8px] leading-[1.15] text-muted-foreground">
              {d}
              <br />
              <b className="text-[9px] text-ink">{16 + i}</b>
            </span>
          ))}
          <div className="relative" style={{ height: 15 * 14 }}>
            {HOURS.map((h) => (
              <span key={h.t} className="absolute right-0.5 -translate-y-1/2 text-[7px] leading-none text-muted-foreground" style={{ top: pct(h.at) }}>
                {h.t}
              </span>
            ))}
          </div>
          <div className="relative col-span-7 rounded-md bg-[#FBE6BF]" style={{ height: H * 14 }}>
            {Array.from({ length: 7 }, (_, d) => (
              <span key={d} className="absolute inset-y-0 w-px bg-white/70" style={{ left: `${(d / 7) * 100}%` }} />
            ))}
            {FREE.map((f, i) => (
              <span
                key={i}
                className="absolute overflow-hidden rounded-[4px] p-[2px]"
                style={{ left: `calc(${(f.d / 7) * 100}% + 1px)`, width: `calc(${100 / 7}% - 2px)`, top: pct(f.s), height: `calc(${pct(f.e)} - ${pct(f.s)})`, background: GREENS[f.step] }}
              >
                {f.faces ? <Faces n={f.faces} more={f.more} /> : null}
              </span>
            ))}
            {PLANS.map((p, i) => {
              const c = PLAN_COLORS[p.color];
              return (
                <span
                  key={i}
                  className={cn("absolute z-10 overflow-hidden rounded-[4px] p-[2px] text-[6px] font-bold leading-[1.1]", p.proposed ? "border border-dashed border-ink" : "border border-ink shadow-[1px_1px_0_var(--ink)]")}
                  style={{
                    left: `calc(${(p.d / 7) * 100}% + 1px)`,
                    width: `calc(${100 / 7}% - 2px)`,
                    top: pct(p.s),
                    height: `calc(${pct(p.e)} - ${pct(p.s)})`,
                    ...(p.proposed
                      ? { color: "var(--ink)", background: "repeating-linear-gradient(45deg, rgba(255,201,60,.35) 0 2px, transparent 2px 6px), var(--surface)" }
                      : { background: c.solid, color: c.onSolid }),
                  }}
                >
                  {p.title}
                </span>
              );
            })}
            {ringFree && (
              <span
                className="absolute z-20 flex items-center justify-center rounded-[5px] border-[3px] border-sun"
                style={{
                  left: `calc(${(ringFree.d / 7) * 100}% - 1px)`,
                  width: `calc(${100 / 7}% + 2px)`,
                  top: pct(ringFree.s),
                  height: `calc(${pct(ringFree.e)} - ${pct(ringFree.s)})`,
                }}
              >
                <span className="relative flex size-4 items-center justify-center">
                  <span className="absolute inline-flex size-full rounded-full bg-white/80 motion-safe:animate-ping" />
                  <span className="relative size-3 rounded-full bg-white shadow" />
                </span>
              </span>
            )}
            {markers.map((m) => (
              <Marker key={m.n} {...m} />
            ))}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}
