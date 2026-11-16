import { timingSafeEqual } from "node:crypto";
import { syncDueFeeds } from "@/lib/calendar/sync";

export const runtime = "nodejs";
export const maxDuration = 60;

// Daily safety-net refresh. Vercel Cron calls this with
// `Authorization: Bearer $CRON_SECRET`. The app also refreshes stale calendars
// whenever someone opens it, so this mostly covers quiet days.
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response("Not configured", { status: 503 });

  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    return Response.json(await syncDueFeeds({ limit: 50, minAgeMinutes: 20 }));
  } catch {
    return Response.json({ error: "sync failed" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
