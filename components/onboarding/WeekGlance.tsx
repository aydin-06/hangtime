import { DAY_NAMES, GRID_END_MIN, GRID_START_MIN, addDaysKey, fmtDateKey } from "@/lib/time";
import type { Interval } from "@/lib/manual-week";

const SPAN = GRID_END_MIN - GRID_START_MIN;
const LABELS = [
  { at: 540, text: "9a" },
  { at: 720, text: "12p" },
  { at: 900, text: "3p" },
  { at: 1080, text: "6p" },
  { at: 1260, text: "9p" },
];

/** The member's week, read-only, in a white rounded card: grey (#CFC6B6) blocks where they are busy. */
export function WeekGlance({ weekStart, days }: { weekStart: string; days: Interval[][] }) {
  const busy = days.reduce((n, d) => n + d.length, 0);
  return (
    <div
      role="img"
      aria-label={`Your week, Monday to Sunday, 8 AM to midnight. ${busy === 0 ? "No busy times." : `${busy} busy ${busy === 1 ? "stretch" : "stretches"}, shown in grey.`}`}
      className="rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-3"
    >
      <div className="grid grid-cols-[1.75rem_repeat(7,minmax(0,1fr))] gap-x-1">
        <span />
        {DAY_NAMES.map((d, i) => (
          <span key={d} className="pb-1.5 text-center text-[0.625rem] leading-tight text-muted-foreground">
            {d}
            <br />
            <b className="text-[0.6875rem] text-ink">{dayNumber(weekStart, i)}</b>
          </span>
        ))}
        <div className="relative h-52">
          {LABELS.map((l) => (
            <span key={l.text} className="absolute right-1 -translate-y-1/2 text-[0.5625rem] leading-none text-muted-foreground" style={{ top: `${((l.at - GRID_START_MIN) / SPAN) * 100}%` }}>
              {l.text}
            </span>
          ))}
        </div>
        {days.map((blocks, d) => (
          <div key={d} className="relative h-52 rounded-md border border-line bg-white">
            {blocks.map((b, i) => (
              <span
                key={i}
                className="absolute inset-x-[2px] rounded-[5px] bg-[#CFC6B6]"
                style={{ top: `${((b.start - GRID_START_MIN) / SPAN) * 100}%`, height: `${((b.end - b.start) / SPAN) * 100}%` }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const dayNumber = (weekStart: string, i: number) => fmtDateKey(addDaysKey(weekStart, i), "d");
