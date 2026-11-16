import { beforeAll, describe, expect, it } from "vitest";
import { IcsError, parseCalendar } from "@/lib/calendar/ics";
import { MAX_UPLOAD_CHARS, trimIcs } from "@/lib/calendar/trim";
import { normalizeFeedUrl } from "@/lib/calendar/url";
import { decryptSecret, encryptSecret } from "@/lib/calendar/crypto";

const FROM = new Date("2026-10-25T00:00:00Z");
const TO = new Date("2026-11-30T00:00:00Z");
const base = { from: FROM, to: TO, includeTitles: true };

const cal = (events: string, header = "X-WR-CALNAME:me@example.com\r\n") =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//test//EN\r\n${header}${events}END:VCALENDAR\r\n`;

const ev = (lines: string[]) =>
  `BEGIN:VEVENT\r\nUID:${Math.random().toString(36).slice(2)}@test\r\nDTSTAMP:20261101T000000Z\r\n${lines.join("\r\n")}\r\nEND:VEVENT\r\n`;

const iso = (r: ReturnType<typeof parseCalendar>) => r.events.map((e) => e.startsAt.toISOString());

describe("parseCalendar: basics", () => {
  it("reads a UTC event with its title", () => {
    const r = parseCalendar(
      cal(ev(["DTSTART:20261116T180000Z", "DTEND:20261116T190000Z", "SUMMARY:Study group"])),
      base,
    );
    expect(r.events).toHaveLength(1);
    expect(r.events[0].startsAt.toISOString()).toBe("2026-11-16T18:00:00.000Z");
    expect(r.events[0].endsAt.toISOString()).toBe("2026-11-16T19:00:00.000Z");
    expect(r.events[0].label).toBe("Study group");
    expect(r.calendarName).toBe("me@example.com");
  });

  it("converts a named time zone (Pacific, after daylight saving ended)", () => {
    const r = parseCalendar(
      cal(ev(["DTSTART;TZID=America/Los_Angeles:20261116T100000", "DTEND;TZID=America/Los_Angeles:20261116T110000", "SUMMARY:Lab"])),
      base,
    );
    expect(iso(r)).toEqual(["2026-11-16T18:00:00.000Z"]); // 10:00 PST = 18:00Z
  });

  it("understands Outlook's Windows time zone names", () => {
    const r = parseCalendar(
      cal(ev(["DTSTART;TZID=Pacific Standard Time:20261116T090000", "DTEND;TZID=Pacific Standard Time:20261116T100000", "SUMMARY:Standup"])),
      base,
    );
    expect(iso(r)).toEqual(["2026-11-16T17:00:00.000Z"]); // 09:00 PST = 17:00Z
  });

  it("rejects text that is not a calendar", () => {
    expect(() => parseCalendar("<html>nope</html>", base)).toThrow(IcsError);
  });

  it("keeps only events that touch the window, including ones already in progress", () => {
    const r = parseCalendar(
      cal(
        ev(["DTSTART:20261001T100000Z", "DTEND:20261001T110000Z", "SUMMARY:Too early"]) +
          ev(["DTSTART:20261024T230000Z", "DTEND:20261025T010000Z", "SUMMARY:Overlaps the start"]) +
          ev(["DTSTART:20261201T100000Z", "DTEND:20261201T110000Z", "SUMMARY:Too late"]),
      ),
      base,
    );
    expect(r.events.map((e) => e.label)).toEqual(["Overlaps the start"]);
  });
});

describe("parseCalendar: what counts as busy", () => {
  it("ignores all-day events", () => {
    const r = parseCalendar(
      cal(ev(["DTSTART;VALUE=DATE:20261117", "DTEND;VALUE=DATE:20261118", "SUMMARY:Birthday"])),
      base,
    );
    expect(r.events).toHaveLength(0);
    expect(r.skipped.allDay).toBe(1);
  });

  it("ignores events marked free, cancelled events, and Outlook 'Free'", () => {
    const r = parseCalendar(
      cal(
        ev(["DTSTART:20261116T180000Z", "DTEND:20261116T190000Z", "SUMMARY:Free time", "TRANSP:TRANSPARENT"]) +
          ev(["DTSTART:20261116T200000Z", "DTEND:20261116T210000Z", "SUMMARY:Called off", "STATUS:CANCELLED"]) +
          ev(["DTSTART:20261117T180000Z", "DTEND:20261117T190000Z", "SUMMARY:Outlook free", "X-MICROSOFT-CDO-BUSYSTATUS:FREE"]) +
          ev(["DTSTART:20261118T180000Z", "DTEND:20261118T190000Z", "SUMMARY:Real", "TRANSP:OPAQUE"]),
      ),
      base,
    );
    expect(r.events.map((e) => e.label)).toEqual(["Real"]);
    expect(r.skipped).toMatchObject({ free: 2, cancelled: 1 });
  });

  it("ignores events the owner declined, but not ones someone else declined", () => {
    const r = parseCalendar(
      cal(
        ev([
          "DTSTART:20261116T180000Z", "DTEND:20261116T190000Z", "SUMMARY:I said no",
          "ATTENDEE;PARTSTAT=DECLINED;CN=Me:mailto:me@example.com",
        ]) +
          ev([
            "DTSTART:20261117T180000Z", "DTEND:20261117T190000Z", "SUMMARY:A friend said no",
            "ATTENDEE;PARTSTAT=DECLINED;CN=Friend:mailto:friend@example.com",
            "ATTENDEE;PARTSTAT=ACCEPTED;CN=Me:mailto:me@example.com",
          ]),
      ),
      base,
    );
    expect(r.events.map((e) => e.label)).toEqual(["A friend said no"]);
    expect(r.skipped.declined).toBe(1);
  });

  it("also recognises the owner by an address passed in (not stored anywhere)", () => {
    const r = parseCalendar(
      cal(
        ev(["DTSTART:20261116T180000Z", "DTEND:20261116T190000Z", "SUMMARY:No", "ATTENDEE;PARTSTAT=DECLINED:mailto:Other@School.edu"]),
        "",
      ),
      { ...base, selfEmails: ["other@school.edu"] },
    );
    expect(r.events).toHaveLength(0);
  });

  it("drops titles when asked, and shortens long ones to 40 characters", () => {
    const long = "A".repeat(80);
    const withTitle = parseCalendar(cal(ev(["DTSTART:20261116T180000Z", "DTEND:20261116T190000Z", `SUMMARY:${long}`])), base);
    expect(withTitle.events[0].label).toHaveLength(40);
    expect(withTitle.events[0].label!.endsWith("…")).toBe(true);
    const noTitle = parseCalendar(cal(ev(["DTSTART:20261116T180000Z", "DTEND:20261116T190000Z", "SUMMARY:Secret"])), {
      ...base,
      includeTitles: false,
    });
    expect(noTitle.events[0].label).toBeNull();
  });

  it("caps the number of events and says so", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      ev([`DTSTART:202611${String(10 + i).padStart(2, "0")}T180000Z`, `DTEND:202611${String(10 + i).padStart(2, "0")}T190000Z`, "SUMMARY:x"]),
    ).join("");
    const r = parseCalendar(cal(many), { ...base, maxEvents: 5 });
    expect(r.events).toHaveLength(5);
    expect(r.truncated).toBe(true);
  });
});

describe("parseCalendar: recurring events", () => {
  const weekly = (extra: string[] = []) =>
    ev([
      "DTSTART;TZID=America/Los_Angeles:20261026T100000",
      "DTEND;TZID=America/Los_Angeles:20261026T110000",
      "RRULE:FREQ=WEEKLY;BYDAY=MO",
      "SUMMARY:CS 106B",
      ...extra,
    ]);

  it("keeps 10:00 Pacific across the daylight-saving change (Nov 1, 2026)", () => {
    const r = parseCalendar(cal(weekly()), { ...base, to: new Date("2026-11-10T00:00:00Z") });
    expect(iso(r)).toEqual([
      "2026-10-26T17:00:00.000Z", // PDT, UTC-7
      "2026-11-02T18:00:00.000Z", // PST, UTC-8
      "2026-11-09T18:00:00.000Z",
    ]);
  });

  it("honours deleted instances (EXDATE)", () => {
    const r = parseCalendar(cal(weekly(["EXDATE;TZID=America/Los_Angeles:20261102T100000"])), {
      ...base,
      to: new Date("2026-11-10T00:00:00Z"),
    });
    expect(iso(r)).toEqual(["2026-10-26T17:00:00.000Z", "2026-11-09T18:00:00.000Z"]);
  });

  it("honours a moved instance (RECURRENCE-ID)", () => {
    const moved = ev([
      "RECURRENCE-ID;TZID=America/Los_Angeles:20261109T100000",
      "DTSTART;TZID=America/Los_Angeles:20261109T140000",
      "DTEND;TZID=America/Los_Angeles:20261109T150000",
      "SUMMARY:CS 106B (moved)",
    ]);
    const uid = "same@test";
    const a = weekly().replace(/UID:[^\r]*/, `UID:${uid}`);
    const b = moved.replace(/UID:[^\r]*/, `UID:${uid}`);
    const r = parseCalendar(cal(a + b), { ...base, to: new Date("2026-11-10T00:00:00Z") });
    expect(iso(r)).toContain("2026-11-09T22:00:00.000Z"); // 14:00 PST
    expect(iso(r)).not.toContain("2026-11-09T18:00:00.000Z");
  });

  it("stops at the window end", () => {
    const r = parseCalendar(cal(weekly()), { ...base, to: new Date("2026-11-30T00:00:00Z") });
    expect(r.events).toHaveLength(5); // Oct 26, Nov 2, 9, 16, 23
  });
});

describe("trimIcs", () => {
  const now = new Date("2026-11-15T12:00:00Z");
  const header = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VTIMEZONE\r\nTZID:America/Los_Angeles\r\nEND:VTIMEZONE\r\n";
  const old = ev(["DTSTART:20240105T180000Z", "DTEND:20240105T190000Z", "SUMMARY:Old"]);
  const future = ev(["DTSTART:20261120T180000Z", "DTEND:20261120T190000Z", "SUMMARY:Future"]);
  const oldRecurring = ev(["DTSTART:20240105T180000Z", "DTEND:20240105T190000Z", "RRULE:FREQ=WEEKLY", "SUMMARY:Class"]);

  it("drops finished one-off events, keeps future and recurring ones and the time zones", () => {
    const out = trimIcs(`${header}${old}${future}${oldRecurring}END:VCALENDAR\r\n`, now);
    expect(out).not.toContain("SUMMARY:Old");
    expect(out).toContain("SUMMARY:Future");
    expect(out).toContain("SUMMARY:Class");
    expect(out).toContain("BEGIN:VTIMEZONE");
  });

  it("makes a big history small and still parses", () => {
    const history = Array.from({ length: 500 }, (_, i) =>
      ev([`DTSTART:2023${String((i % 12) + 1).padStart(2, "0")}15T180000Z`, `DTEND:2023${String((i % 12) + 1).padStart(2, "0")}15T190000Z`, "SUMMARY:Past"]),
    ).join("");
    const big = `${header}${history}${future}END:VCALENDAR\r\n`;
    const small = trimIcs(big, now);
    expect(small.length).toBeLessThan(big.length / 10);
    expect(small.length).toBeLessThan(MAX_UPLOAD_CHARS);
    expect(parseCalendar(small, base).events.map((e) => e.label)).toEqual(["Future"]);
  });
});

describe("normalizeFeedUrl", () => {
  it("turns webcal:// into https:// and accepts the three providers", () => {
    const apple = normalizeFeedUrl("webcal://p12-caldav.icloud.com/published/2/abc");
    expect(apple).toMatchObject({ ok: true, provider: "Apple", url: "https://p12-caldav.icloud.com/published/2/abc" });
    expect(normalizeFeedUrl("https://calendar.google.com/calendar/ical/me%40gmail.com/private-xyz/basic.ics")).toMatchObject({ ok: true, provider: "Google" });
    expect(normalizeFeedUrl("https://outlook.office365.com/owa/calendar/a/b/calendar.ics")).toMatchObject({ ok: true, provider: "Outlook" });
    expect(normalizeFeedUrl("https://outlook.live.com/owa/calendar/a/b/cid-1/calendar.ics")).toMatchObject({ ok: true, provider: "Outlook" });
  });

  it("explains the common Google mistake", () => {
    const r = normalizeFeedUrl("https://calendar.google.com/calendar/u/0/r");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/Secret address in iCal format/);
  });

  it("refuses anything that could point the server somewhere else", () => {
    for (const bad of [
      "https://evil.com/calendar.ics",
      "https://calendar.google.com.evil.com/calendar/ical/x/basic.ics",
      "https://evilicloud.com/x.ics",
      "http://calendar.google.com/calendar/ical/x/basic.ics",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost/x.ics",
      "https://user:pass@calendar.google.com/calendar/ical/x/basic.ics",
      "https://calendar.google.com:8443/calendar/ical/x/basic.ics",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "",
    ]) {
      expect(normalizeFeedUrl(bad).ok, bad).toBe(false);
    }
  });
});

describe("secret encryption", () => {
  beforeAll(() => {
    process.env.CALENDAR_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  });

  it("round-trips and never repeats", () => {
    const url = "https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc/basic.ics";
    const a = encryptSecret(url);
    const b = encryptSecret(url);
    expect(a).not.toBe(b);
    expect(a).not.toContain("calendar.google.com");
    expect(decryptSecret(a)).toBe(url);
    expect(decryptSecret(b)).toBe(url);
  });

  it("detects tampering and a wrong key", () => {
    const t = encryptSecret("secret");
    const parts = t.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptSecret(parts.join("."))).toThrow();
    process.env.CALENDAR_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
    expect(() => decryptSecret(t)).toThrow();
    process.env.CALENDAR_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  });

  it("refuses a key of the wrong size", () => {
    const keep = process.env.CALENDAR_ENCRYPTION_KEY;
    process.env.CALENDAR_ENCRYPTION_KEY = "short";
    expect(() => encryptSecret("x")).toThrow(/32 bytes/);
    process.env.CALENDAR_ENCRYPTION_KEY = keep;
  });
});
