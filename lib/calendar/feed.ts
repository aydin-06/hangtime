import "server-only";
import { normalizeFeedUrl } from "./url";

// Fetches a calendar link on a member's behalf. Hardened because the URL came
// from a user: every hop (including redirects) must stay on an allowed
// calendar host over HTTPS, and time and size are capped. Error messages never
// include the link, which is a bearer secret.

export class FeedError extends Error {}

const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_HOPS = 4;

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return await res.text();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new FeedError("That calendar is too big to import (over 5 MB).");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function fetchIcs(url: string): Promise<string> {
  let current = url;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const check = normalizeFeedUrl(current);
    if (!check.ok) {
      throw new FeedError(hop === 0 ? check.error : "The calendar link redirected somewhere that isn't allowed.");
    }

    let res: Response;
    try {
      res = await fetch(check.url, {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          accept: "text/calendar, text/plain;q=0.9, */*;q=0.5",
          "user-agent": "Hangtime-calendar-sync/1.0",
        },
      });
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      throw new FeedError(timedOut ? "The calendar took too long to respond." : "Couldn't reach that calendar.");
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new FeedError("The calendar link redirected without saying where.");
      current = new URL(location, check.url).toString();
      continue;
    }
    if (res.status === 404 || res.status === 410) {
      throw new FeedError("That calendar link doesn't work anymore. It may have been reset, so copy a fresh one.");
    }
    if (res.status === 401 || res.status === 403) {
      throw new FeedError("The calendar refused access. Make sure it's still shared or published.");
    }
    if (!res.ok) throw new FeedError(`The calendar server returned an error (${res.status}).`);

    return await readCapped(res);
  }
  throw new FeedError("The calendar link redirected too many times.");
}
