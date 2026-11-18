// Navigation rules in one place, so they can be tested.

export const SCHEDULER_LINKS = [
  { href: "/scheduler", label: "Overview" },
  { href: "/schedule", label: "Plan" }, // the address stays /schedule; only the label is "Plan"
  { href: "/map", label: "Map" },
  { href: "/ask", label: "Ask" },
] as const;

/** Every address that belongs to the Scheduler. The bottom bar's Scheduler item is active on all of them. */
const SCHEDULER_ADDRESSES = ["/scheduler", "/schedule", "/plans", "/map", "/ask"] as const;

/** Exact match or a sub-path. Plain startsWith would make "/schedule" match "/scheduler". */
export const within = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

export const isSchedulerPath = (p: string) => SCHEDULER_ADDRESSES.some((a) => within(p, a));

/**
 * Whether a section tab is the current one. Overview: /scheduler, and the old /plans address with the plan pages
 * under it (new plan, plan detail). Plan: exactly /schedule, so My schedule (/schedule/me) does not light it.
 * Map and Ask: their page and anything below.
 */
export function sectionActive(pathname: string, href: string): boolean {
  if (href === "/scheduler") return pathname === "/scheduler" || within(pathname, "/plans");
  if (href === "/schedule") return pathname === "/schedule";
  return within(pathname, href);
}
export const isHomePath = (p: string) => p === "/" || within(p, "/posts") || within(p, "/wall");

/**
 * The phone's "Scheduler" title and row of four tabs show only on the four tab pages themselves, not on
 * My schedule, /plans/new or /plans/[id] (they have their own back buttons or close X).
 */
export const showSchedulerTabs = (p: string) => SCHEDULER_LINKS.some((l) => l.href === p);

/** On phones the Overview's "Ask Hangtime" pill is part of the bottom bar (so the two can never overlap). */
export const showsAskBar = (p: string) => p === "/scheduler";

/** Plan detail leads with a map banner, so it has no header bar on phones. */
export const isBannerPage = (p: string) => /^\/plans\/[^/]+$/.test(p) && p !== "/plans/new";

/** My schedule: the header shows the close X there too, and no Scheduler title or tab row. */
export const isMySchedulePath = (p: string) => within(p, "/schedule/me");

/** The account page and everything under it: the header shows a close X there instead of the avatar. */
export const isAccountPath = (p: string) => within(p, "/settings");

// ---- Where the close X goes ---------------------------------------------------------------------------
// A session-only record of the previous in-app path decides it (not document.referrer): with one, the X
// behaves like the browser's back button; without one (a link or a fresh tab), it goes Home.

export const KEY_CURRENT = "ht_cur";
export const KEY_PREVIOUS = "ht_prev";

/** The next state of the record after the app shows `pathname`. */
export function nextHistory(
  state: { current: string | null; previous: string | null },
  pathname: string,
): { current: string; previous: string | null } {
  if (state.current === pathname) return { current: pathname, previous: state.previous };
  return { current: pathname, previous: state.current ?? state.previous };
}

export const closeTarget = (previous: string | null): "back" | "/" => (previous ? "back" : "/");
