// Browser-side shrink for big calendar exports. Vercel caps request bodies at
// 4.5 MB, and a full Google export can hold years of history. We drop events
// that are entirely in the past and not recurring; everything else (recurring
// events, moved instances, time zones) is kept untouched.

export const MAX_UPLOAD_CHARS = 4_000_000;

const DAY_MS = 86_400_000;

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

function keep(block: string, cutoff: string): boolean {
  // Recurring events can reach into the future from an old start date.
  if (/^(RRULE|RDATE)[:;]/im.test(block)) return true;
  const dates: string[] = [];
  for (const key of ["DTSTART", "DTEND", "RECURRENCE-ID"]) {
    const m = new RegExp(`^${key}[^:\\r\\n]*:(\\d{8})`, "im").exec(block);
    if (m) dates.push(m[1]);
  }
  if (dates.length === 0) return true;
  return dates.sort().at(-1)! >= cutoff;
}

/** Removes finished, non-recurring events. Safe to call on any .ics text. */
export function trimIcs(source: string, now = new Date(), keepDays = 2): string {
  const cutoff = ymd(new Date(now.getTime() - keepDays * DAY_MS));
  return source.replace(/BEGIN:VEVENT[\s\S]*?END:VEVENT\r?\n?/g, (block) => (keep(block, cutoff) ? block : ""));
}
