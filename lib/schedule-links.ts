// Where the old Schedule "Mine" side moved: /schedule/me. Builds that address, and the redirect target for old
// /schedule?view=mine links, keeping only the parameters My schedule understands (so nothing else is passed on).

export const ME_TABS = ["manual", "link", "file", "screenshot"] as const;
export type MeTab = (typeof ME_TABS)[number];
export type MeMode = "manual" | "weekly";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** `/schedule/me` plus tab, mode and week when they differ from the defaults (Manual adjust, Manual mode, this week). */
export function meHref(params: { tab?: string; mode?: string; week?: string } = {}): string {
  const q = new URLSearchParams();
  if (params.tab && (ME_TABS as readonly string[]).includes(params.tab) && params.tab !== "manual") q.set("tab", params.tab);
  if (params.mode === "weekly") q.set("mode", "weekly");
  if (params.week && DATE_RE.test(params.week)) q.set("week", params.week);
  const s = q.toString();
  return s ? `/schedule/me?${s}` : "/schedule/me";
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The address an old `/schedule?view=mine&…` link now goes to, from its search parameters. */
export function meRedirectFor(sp: Record<string, string | string[] | undefined>): string {
  return meHref({ tab: first(sp.tab), mode: first(sp.mode), week: first(sp.week) });
}
