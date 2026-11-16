import "server-only";
import { decryptSecret } from "./crypto";
import { fetchIcs, FeedError } from "./feed";
import { IcsError, parseCalendar, type CalendarEvent, type ParseResult } from "./ics";
import { createAnonClient } from "@/lib/supabase/anon";

/** Imported calendars cover the next 8 weeks (plus yesterday, for events in progress). */
export const WINDOW_DAYS = 56;
const DAY_MS = 86_400_000;

export function syncWindow(now = new Date()) {
  return { from: new Date(now.getTime() - DAY_MS), to: new Date(now.getTime() + WINDOW_DAYS * DAY_MS) };
}

/** Shape expected by the replace_import_events / sync_apply SQL functions. */
export function toRpcEvents(events: CalendarEvent[]) {
  return events.map((e) => ({
    starts_at: e.startsAt.toISOString(),
    ends_at: e.endsAt.toISOString(),
    label: e.label,
  }));
}

/** True when both server-only secrets are present and usable. */
export function calendarConfigured(): boolean {
  const key = Buffer.from(process.env.CALENDAR_ENCRYPTION_KEY ?? "", "base64");
  return key.length === 32 && !!process.env.CRON_SECRET;
}

export function parseForWindow(
  text: string,
  opts: { includeTitles: boolean; selfEmails?: string[] },
): ParseResult {
  return parseCalendar(text, { ...syncWindow(), ...opts });
}

export async function loadFeed(
  url: string,
  opts: { includeTitles: boolean; selfEmails?: string[] },
): Promise<ParseResult> {
  return parseForWindow(await fetchIcs(url), opts);
}

/** Error text that is safe to store and show: never anything that could contain a link. */
function safeMessage(e: unknown): string {
  return e instanceof FeedError || e instanceof IcsError ? e.message : "Sync failed. We'll try again later.";
}

export type SyncSummary = { checked: number; ok: number; failed: number; skipped?: boolean };

/**
 * Refreshes calendar links that haven't been tried recently. Runs from the
 * daily cron and whenever someone opens the app. It talks to the database with
 * the shared secret (see the sync_* SQL functions), never with the service role.
 */
export async function syncDueFeeds(opts: { limit?: number; minAgeMinutes?: number } = {}): Promise<SyncSummary> {
  if (!calendarConfigured()) return { checked: 0, ok: 0, failed: 0, skipped: true };
  const secret = process.env.CRON_SECRET!;
  const db = createAnonClient();

  const { data, error } = await db.rpc("sync_list_due", {
    p_secret: secret,
    p_limit: opts.limit ?? 25,
    p_min_age: `${opts.minAgeMinutes ?? 30} minutes`,
  });
  if (error) throw new Error("Couldn't list calendars to refresh.");

  const due = (data ?? []) as {
    import_id: string;
    owner_id: string;
    feed_url_enc: string;
    include_titles: boolean;
  }[];

  const summary: SyncSummary = { checked: due.length, ok: 0, failed: 0 };
  const CONCURRENCY = 3;
  for (let i = 0; i < due.length; i += CONCURRENCY) {
    await Promise.all(
      due.slice(i, i + CONCURRENCY).map(async (row) => {
        try {
          const result = await loadFeed(decryptSecret(row.feed_url_enc), { includeTitles: row.include_titles });
          const { error: applyError } = await db.rpc("sync_apply", {
            p_secret: secret,
            p_import: row.import_id,
            p_events: toRpcEvents(result.events),
          });
          if (applyError) throw new Error("apply failed");
          summary.ok++;
        } catch (e) {
          summary.failed++;
          await db.rpc("sync_fail", { p_secret: secret, p_import: row.import_id, p_error: safeMessage(e) });
        }
      }),
    );
  }
  return summary;
}
