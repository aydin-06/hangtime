import { expandRecurringEvent, sync, type VEvent } from "node-ical";

// Turns an .ics calendar into a list of busy intervals.
//
// Rules (agreed with the owner):
//  - all-day events are ignored (birthdays and holidays shouldn't block a whole day)
//  - events marked "free", cancelled events, and events the calendar owner declined are ignored
//  - recurring events are expanded inside the window, honouring EXDATE and moved instances
//  - titles are optional and cut to 40 characters (the conflicts.label limit)

export type CalendarEvent = { startsAt: Date; endsAt: Date; label: string | null };

export type ParseOptions = {
  from: Date;
  to: Date;
  includeTitles: boolean;
  /** The calendar owner's addresses, used only to spot events they declined. Never stored. */
  selfEmails?: string[];
  maxEvents?: number;
};

export type ParseResult = {
  events: CalendarEvent[];
  calendarName: string | null;
  skipped: { allDay: number; free: number; cancelled: number; declined: number };
  truncated: boolean;
};

export class IcsError extends Error {}

const LABEL_MAX = 40;

function text(v: unknown): string {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && "val" in v) return String((v as { val: unknown }).val ?? "");
  return "";
}

function makeLabel(summary: unknown, includeTitles: boolean): string | null {
  if (!includeTitles) return null;
  const clean = text(summary).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > LABEL_MAX ? `${clean.slice(0, LABEL_MAX - 1)}…` : clean;
}

function attendeeList(e: VEvent): unknown[] {
  const a = (e as { attendee?: unknown }).attendee;
  if (!a) return [];
  return Array.isArray(a) ? a : [a];
}

function declinedBySelf(e: VEvent, self: Set<string>): boolean {
  if (self.size === 0) return false;
  for (const a of attendeeList(e)) {
    const obj = typeof a === "object" && a ? (a as { val?: unknown; params?: Record<string, unknown> }) : null;
    const val = (typeof a === "string" ? a : text(obj?.val)).toLowerCase().replace(/^mailto:/, "").trim();
    const partstat = String(obj?.params?.PARTSTAT ?? "").toUpperCase();
    if (partstat === "DECLINED" && self.has(val)) return true;
  }
  return false;
}

function isFree(e: VEvent): boolean {
  if (e.transparency === "TRANSPARENT") return true;
  // Outlook also writes its own busy status.
  const busy = (e as unknown as Record<string, unknown>)["MICROSOFT-CDO-BUSYSTATUS"];
  return typeof busy === "string" && busy.toUpperCase() === "FREE";
}

export function parseCalendar(source: string, opts: ParseOptions): ParseResult {
  if (!/BEGIN:VCALENDAR/i.test(source)) {
    throw new IcsError("That doesn't look like a calendar. It should be an .ics file or an iCal link.");
  }
  let data: ReturnType<typeof sync.parseICS>;
  try {
    data = sync.parseICS(source);
  } catch {
    throw new IcsError("Couldn't read that calendar file.");
  }

  const calName = text(data.vcalendar?.["WR-CALNAME"]) || null;
  const self = new Set((opts.selfEmails ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean));
  if (calName && calName.includes("@")) self.add(calName.trim().toLowerCase());

  const skipped = { allDay: 0, free: 0, cancelled: 0, declined: 0 };
  const out: CalendarEvent[] = [];
  const { from, to } = opts;

  const consider = (e: VEvent, start: Date, end: Date, fullDay: boolean) => {
    if (fullDay) return void skipped.allDay++;
    if (e.status === "CANCELLED") return void skipped.cancelled++;
    if (isFree(e)) return void skipped.free++;
    if (declinedBySelf(e, self)) return void skipped.declined++;
    if (!(end > start)) return; // zero-length reminders
    if (end <= from || start >= to) return;
    out.push({ startsAt: new Date(start), endsAt: new Date(end), label: makeLabel(e.summary, opts.includeTitles) });
  };

  for (const component of Object.values(data)) {
    if (!component || (component as { type?: string }).type !== "VEVENT") continue;
    const ev = component as VEvent;

    if (ev.rrule) {
      let instances: ReturnType<typeof expandRecurringEvent> = [];
      try {
        instances = expandRecurringEvent(ev, {
          from,
          to,
          includeOverrides: true,
          excludeExdates: true,
          expandOngoing: true,
          maxIterations: 5000,
        });
      } catch {
        continue; // a malformed recurrence rule shouldn't sink the whole calendar
      }
      for (const inst of instances) consider(inst.event ?? ev, inst.start, inst.end, inst.isFullDay);
    } else {
      const start = ev.start as Date | undefined;
      if (!start) continue;
      const fullDay = ev.datetype === "date" || (start as { dateOnly?: boolean }).dateOnly === true;
      const end = (ev.end as Date | undefined) ?? start;
      consider(ev, start, end, fullDay);
    }
  }

  out.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const max = opts.maxEvents ?? 2000;
  const truncated = out.length > max;
  return { events: truncated ? out.slice(0, max) : out, calendarName: calName, skipped, truncated };
}
