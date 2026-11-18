// "Best times this week": the top free windows as compact cards. Moved from the old Overview, so the logic
// can be tested; the windows themselves come from findFreeWindows (unchanged).
import { formatInTimeZone } from "date-fns-tz";
import type { FreeWindow } from "@/lib/availability";
import { heatStep } from "@/lib/colors";
import { TZ, fmtTime, fmtTimeSpan, ptDateKey, ptToDate } from "@/lib/time";

const HOUR = 3_600_000;

/** Prefer a 7 PM start when the window allows two hours from then; otherwise start at the window start. */
export function suggestSlot(w: FreeWindow): { date: string; start: string; end: string } {
  const key = ptDateKey(w.start);
  const evening = ptToDate(key, 19 * 60);
  const start = evening >= w.start && new Date(evening.getTime() + 2 * HOUR) <= w.end ? evening : w.start;
  const end = new Date(Math.min(start.getTime() + 2 * HOUR, w.end.getTime()));
  return { date: key, start: formatInTimeZone(start, TZ, "HH:mm"), end: formatInTimeZone(end, TZ, "HH:mm") };
}

export type BestTimeCard = {
  key: string;
  when: string; // "Today · 7 to 9 PM"
  who: string; // "Everyone is free", "Everyone but Jo", "5 free, 3 busy"
  free: number;
  total: number;
  step: number; // heat colour step, 0 to 4
  href: string; // /plans/new?date=…&start=…&end=…
  aria: string; // "Plan something Today · 7 to 9 PM"
  spoken: string; // read out after the visible text: "3 of 8 free, starting 7 PM"
};

/** The cards for the free windows: when, how many are free, who isn't, and the "Plan" link that pre-fills a time. */
export function bestTimeCards(windows: FreeWindow[], members: { id: string; name: string }[], now: Date): BestTimeCard[] {
  const nameById = new Map(members.map((m) => [m.id, m.name]));
  return windows.map((w) => {
    const free = w.freeMemberIds.length;
    const notFree = members.filter((m) => !w.freeMemberIds.includes(m.id));
    const today = ptDateKey(w.start) === ptDateKey(now);
    const day = today ? "Today" : formatInTimeZone(w.start, TZ, "EEE");
    const when = `${day} · ${fmtTimeSpan(w.start, w.end)}`;
    const who =
      notFree.length === 0
        ? "Everyone is free"
        : notFree.length <= 2
          ? `Everyone but ${notFree.map((m) => nameById.get(m.id)).join(" and ")}`
          : `${free} free, ${notFree.length} busy`;
    const slot = suggestSlot(w);
    return {
      key: w.start.toISOString(),
      when,
      who,
      free,
      total: members.length,
      step: heatStep(free, members.length),
      href: `/plans/new?date=${slot.date}&start=${slot.start}&end=${slot.end}`,
      aria: `Plan something ${when}`,
      spoken: `${free} of ${members.length} free, starting ${fmtTime(w.start)}`,
    };
  });
}
