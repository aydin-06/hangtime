// Everything the Trips page works out from a trip's numbers, with no database in sight.
import { dayDiff, todayIn, tripRange, tripStatus, type TripLike } from "@/lib/trips";
import { fmtDateKey } from "@/lib/time";

/** The white pill on a card's cover: "In 52 days", "Starts tomorrow", "Happening now". */
export function countdownPill(t: TripLike, now = new Date()): string {
  const status = tripStatus(t, now);
  if (status === "past") return "Past";
  if (status === "ongoing") return "Happening now";
  const n = dayDiff(todayIn(t.timezone, now), t.start_date);
  if (n === 1) return "Starts tomorrow";
  return `In ${n} days`;
}

export const goingText = (n: number) => `${n} going`;
/** "· 2 can't make it", or nothing when nobody has opted out. */
export const notGoingText = (n: number) => (n > 0 ? `· ${n} can’t make it` : "");
export const ideasText = (n: number) => `${n} ${n === 1 ? "idea" : "ideas"}`;
/** Counts going members who have entered at least one arrival or departure. */
export const travelText = (withTravel: number, going: number) => `${withTravel} of ${going} travel in`;

export type Chip = { text: string; tone: "good" | "bad" | "plain" };

/** The three status chips under a card. */
export function statusChips(s: { hasLodging: boolean; travelIn: number; going: number; ideas: number }): Chip[] {
  return [
    s.hasLodging ? { text: "Lodging set", tone: "good" } : { text: "No lodging yet", tone: "bad" },
    { text: travelText(s.travelIn, s.going), tone: "plain" },
    { text: ideasText(s.ideas), tone: "plain" },
  ];
}

/** "Oct 9 to 11, 2026" (same month), "Oct 30 to Nov 2, 2026", "Dec 28, 2026 to Jan 2, 2027". */
export function rangeWithYear(t: Pick<TripLike, "start_date" | "end_date">): string {
  const sy = t.start_date.slice(0, 4);
  const ey = t.end_date.slice(0, 4);
  if (sy !== ey) return `${fmtDateKey(t.start_date, "MMM d, yyyy")} to ${fmtDateKey(t.end_date, "MMM d, yyyy")}`;
  return `${tripRange(t)}, ${ey}`;
}

/** An archive row's second line: "Oct 9 to 11, 2026 · 7 went". */
export const archivedMeta = (t: Pick<TripLike, "start_date" | "end_date">, went: number) => `${rangeWithYear(t)} · ${went} went`;

/** The one link on an archive row: the trip's scrapbook posts if there are any, else a way to add one. */
export function scrapbookLink(slug: string, postCount: number): { href: string; label: string } {
  return postCount > 0
    ? { href: `/scrapbook?trip=${slug}`, label: "In scrapbook" }
    : { href: `/posts/new?trip=${slug}`, label: "Add to scrapbook" };
}

// ---- Placeholder cover ---------------------------------------------------------------------------------

const TONES: [string, string][] = [
  ["#C9D9D6", "#A9C4B4"],
  ["#F3D2C4", "#F2B84B"],
  ["#D5E0D2", "#B7CBB0"],
  ["#E4D5BA", "#C9B48E"],
  ["#DCD3E8", "#B9A7D4"],
  ["#CFE0EC", "#9DBBD6"],
];
const SHAPES = [
  "polygon(0 100%, 0 55%, 22% 10%, 40% 50%, 58% 0, 80% 45%, 100% 20%, 100% 100%)",
  "polygon(0 100%, 0 70%, 30% 60%, 45% 15%, 55% 15%, 68% 60%, 100% 55%, 100% 100%)",
  "polygon(0 100%, 0 40%, 18% 60%, 38% 20%, 60% 55%, 78% 25%, 100% 50%, 100% 100%)",
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Two soft palette tones and a ridge shape picked from the trip's id, so a trip always looks the same. */
export function coverPlaceholder(tripId: string): { tone: string; tone2: string; shape: string } {
  const h = hash(tripId);
  const [tone, tone2] = TONES[(h >>> 16) % TONES.length]; // tone and ridge use different bits, so they vary independently
  return { tone, tone2, shape: SHAPES[(h >>> 4) % SHAPES.length] };
}

// ---- Cover photo files -----------------------------------------------------------------------------------

export const COVER_WIDTH = 1200;
export const COVER_THUMB_WIDTH = 200;
export const COVER_QUALITY = 0.85;

/** `trips/{trip id}/{file id}.jpg`. */
export const coverPath = (tripId: string, fileId: string) => `trips/${tripId}/${fileId}.jpg`;
/** The 200 px thumbnail stored beside a cover: `…/{file id}_thumb.jpg`. */
export const coverThumbPath = (path: string) => path.replace(/\.jpg$/, "_thumb.jpg");

/** A cover path is valid only directly inside its own trip's folder. */
export function isCoverPathOf(path: string, tripId: string): boolean {
  return new RegExp(`^trips/${tripId}/[A-Za-z0-9_-]+\\.jpg$`).test(path) && !path.endsWith("_thumb.jpg");
}

/** Height for a given width, keeping the photo's shape. */
export const scaledHeight = (w: number, h: number, toWidth: number) => Math.max(1, Math.round((h * toWidth) / w));
