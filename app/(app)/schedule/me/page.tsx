import type { Metadata } from "next";
import Link from "next/link";
import { CalendarConnect } from "@/components/availability/CalendarConnect";
import { ManualWeekGrid } from "@/components/availability/ManualWeekGrid";
import { ScreenshotImport } from "@/components/availability/ScreenshotImport";
import { SegmentedLinks } from "@/components/availability/SegmentedLinks";
import { ShareToggle } from "@/components/availability/ShareToggle";
import { WeekGrid } from "@/components/availability/WeekGrid";
import { requireMember } from "@/lib/auth";
import { calendarConfigured } from "@/lib/calendar/sync";
import { getCalendarImports, getMySchedule, getWeekEdits } from "@/lib/data";
import { meHref, type MeMode, type MeTab } from "@/lib/schedule-links";
import { addDaysKey, ptToDate, todayKey, weekStartKey } from "@/lib/time";

export const metadata: Metadata = { title: "My schedule" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Everything for setting your own availability, in one focused page (it has no Scheduler tab row; its header
 * shows a close X). This is the old "Mine" side of the Schedule page, moved here as it was.
 */
export default async function MySchedulePage({ searchParams }: { searchParams: SearchParams }) {
  const { userId, profile } = await requireMember("/schedule/me");
  const sp = await searchParams;
  const [{ blocks, conflicts }, imports] = await Promise.all([getMySchedule(userId), getCalendarImports()]);

  // Manual adjust is always the default tab.
  const hasSetup = imports.length > 0 || blocks.length > 0 || conflicts.length > 0;
  const requested = first(sp.tab);
  const tab: MeTab = requested === "link" || requested === "file" || requested === "screenshot" ? requested : "manual";
  const mode: MeMode = first(sp.mode) === "weekly" ? "weekly" : "manual";

  const weekBlocks = blocks.map((b) => ({ day: b.day_of_week, start: b.start_min, end: b.end_min, label: b.label }));

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="page-title">My schedule</h1>
        <p className="text-sm text-muted-foreground">Your busy times. Friends see when you&apos;re busy, and what, only if you share it.</p>
      </header>

      <ShareToggle initial={profile.share_details} />

      <SegmentedLinks
        label="How to set your schedule"
        active={tab}
        small
        items={[
          { key: "manual", label: "Manual adjust", href: meHref({ tab: "manual" }) },
          { key: "link", label: "Paste link", href: meHref({ tab: "link" }) },
          { key: "file", label: "Upload file", href: meHref({ tab: "file" }) },
          { key: "screenshot", label: "Screenshot", href: meHref({ tab: "screenshot" }) },
        ]}
      />

      {tab === "manual" && !hasSetup && (
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Have a calendar already? Paste link or Upload file will fill this in for you.</p>
          <p>
            Have a screenshot of your schedule?{" "}
            <Link href={meHref({ tab: "screenshot" })} replace className="font-semibold text-cypress underline-offset-4 hover:underline">
              Read it in
            </Link>
          </p>
        </div>
      )}

      {tab === "screenshot" ? (
        <ScreenshotImport currentWeekly={weekBlocks} thisWeek={weekStartKey(new Date())} />
      ) : tab !== "manual" ? (
        <CalendarConnect sources={imports} configured={calendarConfigured()} mode={tab} />
      ) : (
        <div className="space-y-5">
          <div className="space-y-2">
            <SegmentedLinks
              label="Manual or weekly"
              active={mode}
              small
              items={[
                { key: "manual", label: "Manual", href: meHref({ tab: "manual" }) },
                { key: "weekly", label: "Weekly", href: meHref({ tab: "manual", mode: "weekly" }) },
              ]}
            />
            <p className="text-sm text-muted-foreground">
              {mode === "manual"
                ? "Set busy times for specific dates, this week or any week ahead. Your weekly schedule shows faded underneath."
                : "Busy times that repeat every week, with no end date, until you change them."}
            </p>
          </div>

          {mode === "weekly" ? <WeekGrid initialBlocks={weekBlocks} /> : <ManualMode weekParam={first(sp.week)} userId={userId} weekly={weekBlocks} calendars={imports} />}
        </div>
      )}
    </div>
  );
}

async function ManualMode({
  weekParam,
  userId,
  weekly,
  calendars,
}: {
  weekParam?: string;
  userId: string;
  weekly: { day: number; start: number; end: number; label: string | null }[];
  calendars: { id: string; name: string }[];
}) {
  const now = new Date();
  const thisWeek = weekStartKey(now);
  let week = weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? weekStartKey(ptToDate(weekParam, 720)) : thisWeek;
  if (week < thisWeek) week = thisWeek; // the past can't be changed

  const days = await getWeekEdits(userId, week, new Map(calendars.map((c) => [c.id, c.name])));
  const prev = addDaysKey(week, -7);

  return (
    <ManualWeekGrid
      key={week}
      weekStart={week}
      weekly={weekly}
      days={days}
      todayKey={todayKey(now)}
      nowIso={now.toISOString()}
      prevHref={week > thisWeek ? meHref({ tab: "manual", week: prev === thisWeek ? undefined : prev }) : null}
      nextHref={meHref({ tab: "manual", week: addDaysKey(week, 7) })}
      thisWeekHref={meHref({ tab: "manual" })}
      weeklyModeHref={meHref({ tab: "manual", mode: "weekly" })}
    />
  );
}
