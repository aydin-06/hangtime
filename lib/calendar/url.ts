// Calendar link validation. Safe to import anywhere (no secrets, no network).
// Only a short list of calendar providers is allowed: the server fetches these
// links on a person's behalf, so an open "fetch any URL" feature would be a
// server-side request forgery hole.

export type Provider = "Google" | "Outlook" | "Apple";

const ALLOWED: { suffix: string; provider: Provider }[] = [
  { suffix: "calendar.google.com", provider: "Google" },
  { suffix: "outlook.office365.com", provider: "Outlook" },
  { suffix: "outlook.office.com", provider: "Outlook" },
  { suffix: "outlook.live.com", provider: "Outlook" },
  { suffix: "icloud.com", provider: "Apple" },
];

export const PROVIDER_CALENDAR_NAME: Record<Provider, string> = {
  Google: "Google Calendar",
  Outlook: "Outlook Calendar",
  Apple: "Apple Calendar",
};

export type NormalizedFeed =
  | { ok: true; url: string; provider: Provider }
  | { ok: false; error: string };

export function providerForHost(host: string): Provider | null {
  const h = host.toLowerCase();
  const hit = ALLOWED.find((a) => h === a.suffix || h.endsWith(`.${a.suffix}`));
  return hit?.provider ?? null;
}

/** Accepts https:// and webcal:// links from Google, Outlook and Apple calendars. */
export function normalizeFeedUrl(input: string): NormalizedFeed {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Paste your calendar link." };

  let url: URL;
  try {
    url = new URL(raw.replace(/^webcals?:\/\//i, "https://"));
  } catch {
    return { ok: false, error: "That doesn't look like a link." };
  }
  if (url.protocol !== "https:") return { ok: false, error: "The link has to start with https:// or webcal://." };
  if (url.username || url.password) return { ok: false, error: "That link has a username in it, which isn't supported." };
  if (url.port && url.port !== "443") return { ok: false, error: "That link uses an unusual port, which isn't supported." };

  const provider = providerForHost(url.hostname);
  if (!provider) {
    return {
      ok: false,
      error: "Only Google, Outlook and Apple (iCloud) calendar links work for now. Use the file upload for other calendars.",
    };
  }
  if (provider === "Google" && !url.pathname.includes("/ical/")) {
    return {
      ok: false,
      error:
        "That's a Google Calendar page, not the iCal link. In Calendar settings, copy \"Secret address in iCal format\" (it ends in .ics).",
    };
  }
  return { ok: true, url: url.toString(), provider };
}
