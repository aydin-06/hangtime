// Reading a calendar screenshot: the model's output shape, the prompt, and the clean-up that turns whatever
// the model returned into blocks the review screen can trust. No model, network or image handling here, so
// it can be tested with saved example outputs.
import { z } from "zod";
import { addDaysKey } from "@/lib/time";

// ---- What the model is asked for -----------------------------------------------------------------------

const TIME = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;

/** The structured output the model is asked for. (The route validates it, then sanitize() cleans it up.) */
export const visionOutputSchema = z.object({
  weekOf: z.string().nullable().describe("Monday of the week shown, yyyy-MM-dd, if dates are visible"),
  blocks: z.array(
    z.object({
      day: z.number().int().min(0).max(6).describe("0 = Monday"),
      start: z.string().describe('"HH:MM", 24-hour'),
      end: z.string().describe('"HH:MM", 24-hour; "24:00" allowed'),
      label: z.string().nullable().describe("the event name as written, at most 40 characters"),
      looksOneOff: z.boolean().describe("true when it does not look like a weekly repeat"),
    }),
  ),
  unreadable: z.boolean().describe("true when no schedule could be found"),
});
export type VisionOutput = z.infer<typeof visionOutputSchema>;

/** The prompt, as specified. `date` is today's date, yyyy-MM-dd. */
export function visionPrompt(date: string): string {
  return `You read screenshots of calendars and class schedules and list the busy
times they show. Today is ${date}. Times are Pacific time.

- List every event or class block you can see, one entry per day it occurs.
  A class listed as "MWF 10:30-11:20" becomes three entries.
- Copy times exactly as shown. Do not round.
- Use the event name as written for the label. Shorten to 40 characters if
  needed. Use null if there is no name.
- If the picture shows dated days, set weekOf to the Monday of that week.
- Set looksOneOff to true for anything that looks like a single occurrence
  (a dated appointment, a party), and false for classes, shifts and other
  things that look like they repeat every week.
- Ignore all-day events, holidays and reminders without times.
- If you cannot find a schedule in the picture, set unreadable to true and
  return no blocks. Never invent events.`;
}

// ---- What the browser gets back --------------------------------------------------------------------------

/** One busy time as read: a weekday (0 = Monday), "HH:MM" start and end ("24:00" allowed), a label, a hint. */
export type ReadBlock = { day: number; start: string; end: string; label: string | null; looksOneOff: boolean };

export type ReadResult = { weekOf: string | null; blocks: ReadBlock[]; warnings: string[]; unreadable: boolean };

export const MAX_BLOCKS = 200;
export const LABEL_MAX = 40;

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const isDateKey = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** The Monday of the week a date falls in (date keys, so no time zone is involved). */
export function mondayOf(dateKey: string): string {
  const dow = (new Date(`${dateKey}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  return addDaysKey(dateKey, -dow);
}

/**
 * Cleans the model's output. Models make small mistakes, so rather than failing the whole picture this keeps
 * every block that is usable and says how many were not: times must be "HH:MM" (or "24:00") with the end
 * after the start, labels are trimmed to 40 characters, repeats are dropped, a week that is not a Monday
 * becomes its Monday, and there is a ceiling on how many blocks come back.
 */
export function sanitize(raw: VisionOutput): ReadResult {
  const warnings: string[] = [];
  const seen = new Set<string>();
  const blocks: ReadBlock[] = [];
  let skipped = 0;

  for (const b of raw.blocks) {
    const start = b.start.trim();
    const end = b.end.trim();
    if (!TIME.test(start) || start === "24:00" || !TIME.test(end) || minutes(end) <= minutes(start)) {
      skipped++;
      continue;
    }
    const label = b.label?.replace(/\s+/g, " ").trim().slice(0, LABEL_MAX).trim() || null;
    const key = `${b.day}|${start}|${end}|${label ?? ""}`;
    if (seen.has(key)) continue; // an exact repeat adds nothing
    seen.add(key);
    blocks.push({ day: b.day, start, end, label, looksOneOff: b.looksOneOff });
  }

  if (skipped > 0) warnings.push(`${skipped} ${skipped === 1 ? "event" : "events"} had times that couldn't be read and ${skipped === 1 ? "was" : "were"} left out.`);
  let kept = blocks;
  if (blocks.length > MAX_BLOCKS) {
    kept = blocks.slice(0, MAX_BLOCKS);
    warnings.push(`Only the first ${MAX_BLOCKS} events are shown.`);
  }
  kept.sort((a, b) => a.day - b.day || minutes(a.start) - minutes(b.start));

  const weekOf = raw.weekOf && isDateKey(raw.weekOf.trim()) ? mondayOf(raw.weekOf.trim()) : null;
  return { weekOf, blocks: kept, warnings, unreadable: raw.unreadable || kept.length === 0 };
}

// ---- The picture ------------------------------------------------------------------------------------------

/** The browser scales to 2,000 px and JPEG 85%. The upload (base64) must fit Vercel's 4.5 MB request limit. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_DATA_URL_CHARS = Math.ceil((4.4 * 1024 * 1024)); // a data URL longer than this cannot have arrived

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Splits "data:image/jpeg;base64,…" into its type and bytes, refusing anything else or anything too big. */
export function parseDataUrl(dataUrl: string): { ok: true; mime: (typeof IMAGE_TYPES)[number]; bytes: Uint8Array } | { ok: false; reason: "format" | "too_large" } {
  if (dataUrl.length > MAX_DATA_URL_CHARS) return { ok: false, reason: "too_large" };
  const m = /^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!m || !(IMAGE_TYPES as readonly string[]).includes(m[1])) return { ok: false, reason: "format" };
  const bytes = Uint8Array.from(Buffer.from(m[2], "base64"));
  if (bytes.length === 0) return { ok: false, reason: "format" };
  if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, reason: "too_large" };
  return { ok: true, mime: m[1] as (typeof IMAGE_TYPES)[number], bytes };
}

/** The date given to the model: the browser's, if it is a real date within two days of the server's. */
export function dateForPrompt(clientDate: string | undefined, serverDate: string): string {
  if (!clientDate || !isDateKey(clientDate)) return serverDate;
  const diff = Math.abs(Date.parse(`${clientDate}T00:00:00Z`) - Date.parse(`${serverDate}T00:00:00Z`)) / 86_400_000;
  return diff <= 2 ? clientDate : serverDate;
}

// ---- Failures ---------------------------------------------------------------------------------------------

export const MESSAGES = {
  unreadable: "Couldn't find any events in that picture. Try a clearer screenshot of a week view or a class list.",
  not_configured: "Screenshot reading isn't set up yet.",
  failed: "Couldn't read that right now. Try again in a minute.",
  bad_image: "That doesn't look like a PNG, JPEG or WebP picture. Choose another.",
  too_large: "That picture is too large. Try a smaller screenshot.",
} as const;

export type FailureCode = keyof typeof MESSAGES | "daily_limit" | "bad_request" | "unauthorized";

/** A model that can't take images usually says so in a 400-style error; anything else is a plain failure. */
export function classifyModelError(e: unknown): "not_supported" | "failed" {
  const status = typeof e === "object" && e && "statusCode" in e ? Number((e as { statusCode?: unknown }).statusCode) : 0;
  const text = e instanceof Error ? e.message : String(e);
  const mentionsImages = /\b(image|images|vision|multimodal|modalit(y|ies)|file part|content part|unsupported (media|content))\b/i.test(text);
  return (status === 400 || status === 422 || status === 415 || status === 404) && mentionsImages ? "not_supported" : "failed";
}
