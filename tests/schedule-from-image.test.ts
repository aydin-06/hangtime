import { describe, expect, it } from "vitest";
import {
  LABEL_MAX, MAX_BLOCKS, MESSAGES, classifyModelError, dateForPrompt, mondayOf, parseDataUrl, sanitize, visionOutputSchema, visionPrompt,
  type VisionOutput,
} from "@/lib/schedule-from-image";

// Saved example outputs, as a model might return them. The real model is never called from tests.
const GOOGLE_WEEK: VisionOutput = {
  weekOf: "2026-11-16",
  blocks: [
    { day: 0, start: "09:00", end: "10:00", label: "CS 106B lecture", looksOneOff: false },
    { day: 2, start: "09:00", end: "10:00", label: "CS 106B lecture", looksOneOff: false },
    { day: 4, start: "09:00", end: "10:00", label: "CS 106B lecture", looksOneOff: false },
    { day: 1, start: "13:30", end: "14:45", label: "MATH 51", looksOneOff: false },
    { day: 3, start: "19:00", end: "21:00", label: "Dinner with Sam", looksOneOff: true },
  ],
  unreadable: false,
};
const CLASS_LIST: VisionOutput = {
  weekOf: null,
  blocks: [0, 2, 4].map((day) => ({ day, start: "10:30", end: "11:20", label: "PHYS 41", looksOneOff: false })),
  unreadable: false,
};
const NOTHING: VisionOutput = { weekOf: null, blocks: [], unreadable: true };

describe("visionOutputSchema", () => {
  it("accepts the examples", () => {
    for (const ex of [GOOGLE_WEEK, CLASS_LIST, NOTHING]) expect(visionOutputSchema.safeParse(ex).success).toBe(true);
  });
  it("refuses an out-of-range weekday and a missing field", () => {
    expect(visionOutputSchema.safeParse({ ...GOOGLE_WEEK, blocks: [{ ...GOOGLE_WEEK.blocks[0], day: 7 }] }).success).toBe(false);
    expect(visionOutputSchema.safeParse({ weekOf: null, blocks: [] }).success).toBe(false);
  });
});

describe("sanitize", () => {
  it("keeps a clean week view and sorts by day then start", () => {
    const r = sanitize({ ...GOOGLE_WEEK, blocks: [...GOOGLE_WEEK.blocks].reverse() });
    expect(r.unreadable).toBe(false);
    expect(r.warnings).toEqual([]);
    expect(r.weekOf).toBe("2026-11-16");
    expect(r.blocks.map((b) => `${b.day} ${b.start}`)).toEqual(["0 09:00", "1 13:30", "2 09:00", "3 19:00", "4 09:00"]);
    expect(r.blocks.find((b) => b.label === "Dinner with Sam")?.looksOneOff).toBe(true);
  });
  it("turns a class list into one block per day", () => {
    expect(sanitize(CLASS_LIST).blocks).toHaveLength(3);
    expect(sanitize(CLASS_LIST).weekOf).toBeNull();
  });
  it("is unreadable when the model says so, or when nothing usable is left", () => {
    expect(sanitize(NOTHING).unreadable).toBe(true);
    expect(sanitize({ weekOf: null, blocks: [{ day: 0, start: "xx", end: "yy", label: null, looksOneOff: false }], unreadable: false }).unreadable).toBe(true);
  });
  it("leaves out events with unusable times and says how many", () => {
    const r = sanitize({
      weekOf: null,
      unreadable: false,
      blocks: [
        { day: 0, start: "9am", end: "10am", label: "a", looksOneOff: false }, // not HH:MM
        { day: 0, start: "10:00", end: "09:00", label: "b", looksOneOff: false }, // ends before it starts
        { day: 0, start: "10:00", end: "10:00", label: "c", looksOneOff: false }, // empty
        { day: 0, start: "24:00", end: "24:00", label: "d", looksOneOff: false }, // starts at midnight's end
        { day: 1, start: "08:00", end: "09:00", label: "ok", looksOneOff: false },
      ],
    });
    expect(r.blocks.map((b) => b.label)).toEqual(["ok"]);
    expect(r.warnings).toEqual(["4 events had times that couldn't be read and were left out."]);
  });
  it("uses the singular for one event", () => {
    const r = sanitize({ weekOf: null, unreadable: false, blocks: [{ day: 0, start: "nope", end: "10:00", label: null, looksOneOff: false }, { day: 1, start: "08:00", end: "09:00", label: null, looksOneOff: false }] });
    expect(r.warnings).toEqual(["1 event had times that couldn't be read and was left out."]);
  });
  it("allows an end of 24:00 and times to the minute, unrounded", () => {
    const r = sanitize({ weekOf: null, unreadable: false, blocks: [{ day: 6, start: "22:10", end: "24:00", label: "Late shift", looksOneOff: false }] });
    expect(r.blocks[0]).toMatchObject({ start: "22:10", end: "24:00" });
  });
  it("trims labels to 40 characters, collapses spaces, and turns empty ones into null", () => {
    const r = sanitize({
      weekOf: null,
      unreadable: false,
      blocks: [
        { day: 0, start: "08:00", end: "09:00", label: "  A   very\nlong event name that goes on and on and on  ", looksOneOff: false },
        { day: 1, start: "08:00", end: "09:00", label: "   ", looksOneOff: false },
      ],
    });
    expect(r.blocks[0].label!.length).toBeLessThanOrEqual(LABEL_MAX);
    expect(r.blocks[0].label).toBe("A very long event name that goes on and");
    expect(r.blocks[1].label).toBeNull();
  });
  it("drops exact repeats only", () => {
    const b = { day: 0, start: "08:00", end: "09:00", label: "Gym", looksOneOff: false };
    expect(sanitize({ weekOf: null, unreadable: false, blocks: [b, { ...b }] }).blocks).toHaveLength(1);
    expect(sanitize({ weekOf: null, unreadable: false, blocks: [b, { ...b, label: "Yoga" }] }).blocks).toHaveLength(2);
  });
  it("turns a week that isn't a Monday into its Monday, and ignores a bad date", () => {
    expect(sanitize({ ...CLASS_LIST, weekOf: "2026-11-18" }).weekOf).toBe("2026-11-16"); // a Wednesday
    expect(sanitize({ ...CLASS_LIST, weekOf: "2026-11-22" }).weekOf).toBe("2026-11-16"); // a Sunday
    expect(sanitize({ ...CLASS_LIST, weekOf: "next week" }).weekOf).toBeNull();
    expect(sanitize({ ...CLASS_LIST, weekOf: "2026-13-40" }).weekOf).toBeNull();
  });
  it("caps the number of blocks", () => {
    const many = Array.from({ length: MAX_BLOCKS + 25 }, (_, i) => ({ day: i % 7, start: "08:00", end: "09:00", label: `e${i}`, looksOneOff: false }));
    const r = sanitize({ weekOf: null, unreadable: false, blocks: many });
    expect(r.blocks).toHaveLength(MAX_BLOCKS);
    expect(r.warnings.join(" ")).toContain(`first ${MAX_BLOCKS}`);
  });
});

describe("mondayOf", () => {
  it("finds the Monday for every day of a week", () => {
    for (const d of ["2026-11-16", "2026-11-17", "2026-11-20", "2026-11-22"]) expect(mondayOf(d)).toBe("2026-11-16");
    expect(mondayOf("2026-11-23")).toBe("2026-11-23");
  });
});

describe("prompt", () => {
  it("carries today's date and every instruction", () => {
    const p = visionPrompt("2026-11-17");
    expect(p).toContain("Today is 2026-11-17. Times are Pacific time.");
    for (const bit of ['"MWF 10:30-11:20" becomes three entries', "Copy times exactly as shown. Do not round.", "Shorten to 40 characters", "set weekOf to the Monday", "looksOneOff", "Ignore all-day events", "set unreadable to true", "Never invent events."]) expect(p).toContain(bit);
  });
});

describe("parseDataUrl", () => {
  const ok = `data:image/jpeg;base64,${Buffer.from("hello world").toString("base64")}`;
  it("reads a base64 data URL into its type and bytes", () => {
    const r = parseDataUrl(ok);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.mime).toBe("image/jpeg");
      expect(Buffer.from(r.bytes).toString()).toBe("hello world");
    }
  });
  it("accepts PNG and WebP, refuses other types and malformed input", () => {
    expect(parseDataUrl(ok.replace("jpeg", "png")).ok).toBe(true);
    expect(parseDataUrl(ok.replace("jpeg", "webp")).ok).toBe(true);
    expect(parseDataUrl(ok.replace("jpeg", "gif"))).toEqual({ ok: false, reason: "format" });
    expect(parseDataUrl(ok.replace("jpeg", "heic"))).toEqual({ ok: false, reason: "format" });
    expect(parseDataUrl("data:text/html;base64,PGI+")).toEqual({ ok: false, reason: "format" });
    expect(parseDataUrl("https://example.com/a.jpg")).toEqual({ ok: false, reason: "format" });
    expect(parseDataUrl("data:image/jpeg;base64,")).toEqual({ ok: false, reason: "format" });
    expect(parseDataUrl("data:image/jpeg;base64,@@@@")).toEqual({ ok: false, reason: "format" });
  });
  it("refuses a picture over 4 MB, and a data URL too long to have arrived", () => {
    const big = `data:image/jpeg;base64,${Buffer.alloc(4 * 1024 * 1024 + 10).toString("base64")}`;
    expect(parseDataUrl(big)).toEqual({ ok: false, reason: "too_large" });
    expect(parseDataUrl(`data:image/jpeg;base64,${"A".repeat(6 * 1024 * 1024)}`)).toEqual({ ok: false, reason: "too_large" });
  });
});

describe("dateForPrompt", () => {
  it("uses the browser's date when it is real and close to the server's", () => {
    expect(dateForPrompt("2026-11-17", "2026-11-17")).toBe("2026-11-17");
    expect(dateForPrompt("2026-11-18", "2026-11-17")).toBe("2026-11-18");
  });
  it("falls back to the server's date for a bad, missing or far-off date", () => {
    expect(dateForPrompt(undefined, "2026-11-17")).toBe("2026-11-17");
    expect(dateForPrompt("yesterday", "2026-11-17")).toBe("2026-11-17");
    expect(dateForPrompt("2020-01-01", "2026-11-17")).toBe("2026-11-17");
  });
});

describe("classifyModelError", () => {
  it("recognises a model that can't take images", () => {
    expect(classifyModelError(Object.assign(new Error("This model does not support image input"), { statusCode: 400 }))).toBe("not_supported");
    expect(classifyModelError(Object.assign(new Error("Invalid content part: image_url is not supported"), { statusCode: 422 }))).toBe("not_supported");
  });
  it("calls everything else a plain failure", () => {
    expect(classifyModelError(new Error("The operation was aborted due to timeout"))).toBe("failed");
    expect(classifyModelError(Object.assign(new Error("Rate limit exceeded"), { statusCode: 429 }))).toBe("failed");
    expect(classifyModelError(Object.assign(new Error("Internal error"), { statusCode: 500 }))).toBe("failed");
    expect(classifyModelError(Object.assign(new Error("Bad request: temperature out of range"), { statusCode: 400 }))).toBe("failed");
  });
  it("has the plan's messages", () => {
    expect(MESSAGES.unreadable).toBe("Couldn't find any events in that picture. Try a clearer screenshot of a week view or a class list.");
    expect(MESSAGES.not_configured).toBe("Screenshot reading isn't set up yet.");
    expect(MESSAGES.failed).toBe("Couldn't read that right now. Try again in a minute.");
  });
});
