"use server";

import { memberAction } from "@/lib/auth";
import { parseCursor } from "@/lib/scrapbook";
import { findTripBySlug, getScrapbookPage } from "@/lib/scrapbook-data";

/** The next page of the Scrapbook. The cursor is validated strictly before it reaches the database. */
export async function loadScrapbook(cursor: string, tripSlug: string | null) {
  return memberAction(async () => {
    const c = parseCursor(cursor);
    if (!c) throw new Error("bad cursor");
    const trip = await findTripBySlug(tripSlug);
    return getScrapbookPage(c, trip?.id ?? null);
  });
}
