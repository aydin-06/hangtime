/** Onboarding (the welcome steps): the order, where Back and Skip go, and the starting name. */

export const AFTER_WELCOME_COOKIE = "hangtime_after_welcome";

export const STAGES = ["You", "Home", "Calendar", "Tour"] as const;

export const CALENDAR_SOURCES = ["google", "apple", "outlook", "screenshot", "paint"] as const;
export type CalendarSource = (typeof CALENDAR_SOURCES)[number];
export const isCalendarSource = (s: string): s is CalendarSource => (CALENDAR_SOURCES as readonly string[]).includes(s);

export const TOUR_CARDS = [1, 2, 3] as const;
export const isTourCard = (s: string): boolean => (TOUR_CARDS as readonly number[]).includes(Number(s)) && String(Number(s)) === s;

export type Step = {
  /** Which of the four parts the progress bar highlights, or null for no bar (Done). */
  stage: 0 | 1 | 2 | 3 | null;
  back: string | null;
  skip: string | null;
};

/** The pieces of /welcome/... a page is at, with no leading /welcome. e.g. "name", "calendar/google", "tour/2". */
export function stepFor(path: string): Step | null {
  const p = path.replace(/^\/?welcome\/?/, "").replace(/\/+$/, "");
  const [a, b] = p.split("/");
  switch (a) {
    case "name":
      return { stage: 0, back: null, skip: null };
    case "photo":
      return { stage: 0, back: "/welcome/name", skip: "/welcome/home" };
    case "home":
      return { stage: 1, back: "/welcome/photo", skip: "/welcome/calendar" };
    case "calendar":
      if (!b) return { stage: 2, back: "/welcome/home", skip: "/welcome/tour/1" };
      if (b === "done") return { stage: 2, back: "/welcome/calendar", skip: null };
      return isCalendarSource(b) ? { stage: 2, back: "/welcome/calendar", skip: "/welcome/tour/1" } : null;
    case "tour":
      if (!b || !isTourCard(b)) return null;
      return { stage: 3, back: b === "1" ? "/welcome/calendar" : `/welcome/tour/${Number(b) - 1}`, skip: "/welcome/done" };
    case "done":
      return { stage: null, back: null, skip: null };
    default:
      return null;
  }
}

/** The state of one part of the progress bar. */
export function stageState(index: number, current: number | null): "done" | "current" | "later" {
  if (current === null) return "later";
  return index < current ? "done" : index === current ? "current" : "later";
}

type Claims = { email?: unknown; user_metadata?: Record<string, unknown> | null } | null | undefined;

const clean = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");

/**
 * The name the join step starts the profile with (the person picks their real one on the first welcome step):
 * their first name from the sign-in provider if it gave one, else the part of their email before the @, cut to
 * 30 characters, else "Friend".
 */
export function startingName(claims: Claims): string {
  const meta = claims?.user_metadata ?? {};
  const given = clean(meta.given_name) || clean(meta.full_name || meta.name).split(" ")[0];
  const fromEmail = clean(claims?.email).split("@")[0] ?? "";
  const name = (given || fromEmail).slice(0, 30).trim();
  return name || "Friend";
}
