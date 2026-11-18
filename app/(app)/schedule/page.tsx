import type { Metadata } from "next";
import Link from "next/link";
import { CalendarConnect } from "@/components/availability/CalendarConnect";
import { GroupCalendar } from "@/components/availability/GroupCalendar";
import { ManualWeekGrid } from "@/components/availability/ManualWeekGrid";
import { ScreenshotImport } from "@/components/availability/ScreenshotImport";
import { ShareToggle } from "@/components/availability/ShareToggle";
import { WeekGrid } from "@/components/availability/WeekGrid";
import { requireMember } from "@/lib/auth";
import { calendarConfigured } from "@/lib/calendar/sync";
import {
  getAvailabilityData,
  getCalendarImports,
  getCalendarPlans,
  getMembers,
  getMySchedule,
  getWeekEdits,
} from "@/lib/data";
import { serializeAvailability } from "@/lib/availability-serial";
import { addDaysKey, ptToDate, todayKey, weekStartKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Schedule" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

type Tab = "manual" | "link" | "file" | "screenshot";
type Mode = "manual" | "weekly";

/**
 * Build links for the Mine side. Group is the default view, so these always say view=mine;
 * everything else is kept only when it differs from the defaults.
 */
function href(params: Record<string, string | undefined>) {
  const q = new URLSearchParams({ view: "mine" });
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  return `/schedule?${q.toString()}`;
}

export default async function SchedulePage({ searchParams }: { searchParams: SearchParams }) {
  const { userId, profile } = await requireMember("/schedule");
  const sp = await searchParams;
  // Group is the default. /schedule?view=mine shows Mine.
  const view = first(sp.view) === "mine" ? "mine" : "group";

  const heading = <ScheduleHeading view={view} />;

  return (
    <div className="space-y-6">
      {view === "mine" ? (
        <>
          {heading}
          <Mine userId={userId} share={profile.share_details} sp={sp} />
        </>
      ) : (
        // On Group the heading sits on the calendar's title line, beside the week arrows.
        <Group weekParam={first(sp.week)} modeParam={first(sp.mode)} dayParam={first(sp.day)} meId={userId} heading={heading} />
      )}
    </div>
  );
}

/** The page title and the Group / Mine switch (Group first). */
function ScheduleHeading({ view }: { view: "mine" | "group" }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
      <h1 className="page-title max-lg:sr-only">Schedule</h1>
      <div className="lg:w-56">
        <SegmentedLinks
          label="Schedule view"
          active={view}
          items={[
            { key: "group", label: "Group", href: "/schedule" },
            { key: "mine", label: "Mine", href: "/schedule?view=mine" },
          ]}
        />
      </div>
    </div>
  );
}

function SegmentedLinks({
  label,
  active,
  items,
  small = false,
}: {
  label: string;
  active: string;
  items: { key: string; label: string; href: string }[];
  small?: boolean;
}) {
  return (
    // Four or more items would squeeze on a phone, so they sit in two rows there.
    <nav aria-label={label} className={cn("flex rounded-full bg-sand p-1", items.length > 3 && "max-sm:grid max-sm:grid-cols-2 max-sm:gap-1 max-sm:rounded-3xl")}>
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          scroll={false}
          aria-current={active === it.key ? "page" : undefined}
          className={cn(
            "flex min-h-10 flex-1 items-center justify-center rounded-full px-2 font-semibold transition-colors duration-150",
            small ? "text-sm" : "text-[0.95rem]",
            active === it.key
              ? "bg-surface text-ink shadow-[0_1px_2px_rgba(30,42,38,.12)]"
              : "text-muted-foreground hover:text-ink",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

async function Mine({
  userId,
  share,
  sp,
}: {
  userId: string;
  share: boolean;
  sp: Record<string, string | string[] | undefined>;
}) {
  const [{ blocks, conflicts }, imports] = await Promise.all([getMySchedule(userId), getCalendarImports()]);

  // Manual adjust is always the default tab.
  const hasSetup = imports.length > 0 || blocks.length > 0 || conflicts.length > 0;
  const requested = first(sp.tab);
  const tab: Tab = requested === "link" || requested === "file" || requested === "screenshot" ? requested : "manual";
  const mode: Mode = first(sp.mode) === "weekly" ? "weekly" : "manual";

  const weekBlocks = blocks.map((b) => ({
    day: b.day_of_week,
    start: b.start_min,
    end: b.end_min,
    label: b.label,
  }));

  return (
    <div className="space-y-5">
      <SegmentedLinks
        label="How to set your schedule"
        active={tab}
        small
        items={[
          { key: "manual", label: "Manual adjust", href: href({ tab: "manual" }) },
          { key: "link", label: "Paste link", href: href({ tab: "link" }) },
          { key: "file", label: "Upload file", href: href({ tab: "file" }) },
          { key: "screenshot", label: "Screenshot", href: href({ tab: "screenshot" }) },
        ]}
      />

      {tab === "manual" && !hasSetup && (
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Have a calendar already? Paste link or Upload file will fill this in for you.</p>
          <p>
            Have a screenshot of your schedule?{" "}
            <Link href={href({ tab: "screenshot" })} className="font-semibold text-cypress underline-offset-4 hover:underline">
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
          <ShareToggle initial={share} />

          <div className="space-y-2">
            <SegmentedLinks
              label="Manual or weekly"
              active={mode}
              small
              items={[
                { key: "manual", label: "Manual", href: href({ tab: "manual" }) },
                { key: "weekly", label: "Weekly", href: href({ tab: "manual", mode: "weekly" }) },
              ]}
            />
            <p className="text-sm text-muted-foreground">
              {mode === "manual"
                ? "Set busy times for specific dates, this week or any week ahead. Your weekly schedule shows faded underneath."
                : "Busy times that repeat every week, with no end date, until you change them."}
            </p>
          </div>

          {mode === "weekly" ? (
            <WeekGrid initialBlocks={weekBlocks} />
          ) : (
            <ManualMode weekParam={first(sp.week)} userId={userId} weekly={weekBlocks} calendars={imports} />
          )}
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
  let week =
    weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? weekStartKey(ptToDate(weekParam, 720)) : thisWeek;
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
      prevHref={week > thisWeek ? href({ tab: "manual", week: prev === thisWeek ? undefined : prev }) : null}
      nextHref={href({ tab: "manual", week: addDaysKey(week, 7) })}
      thisWeekHref={href({ tab: "manual" })}
      weeklyModeHref={href({ tab: "manual", mode: "weekly" })}
    />
  );
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function Group({
  weekParam,
  modeParam,
  dayParam,
  meId,
  heading,
}: {
  weekParam?: string;
  modeParam?: string;
  dayParam?: string;
  meId: string;
  heading: React.ReactNode;
}) {
  const now = new Date();
  const thisWeek = weekStartKey(now);
  // /schedule?view=group&mode=day&day=YYYY-MM-DD shows that day (today without `day`). A `day` also
  // decides which week to load.
  const urlMode = modeParam === "day" ? "day" : modeParam === "week" ? "week" : null;
  const urlDay = dayParam && DATE_RE.test(dayParam) ? dayParam : null;
  const week = urlDay
    ? weekStartKey(ptToDate(urlDay, 720))
    : weekParam && DATE_RE.test(weekParam)
      ? weekStartKey(ptToDate(weekParam, 720))
      : thisWeek;
  const from = ptToDate(week, 0);
  const to = ptToDate(addDaysKey(week, 7), 0);

  const [data, members, plans] = await Promise.all([getAvailabilityData(from, to), getMembers(), getCalendarPlans(from, to)]);

  return (
    <GroupCalendar
      data={serializeAvailability(data)}
      members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))}
      meId={meId}
      heading={heading}
      plans={plans}
      weekStart={week}
      todayKey={todayKey(now)}
      nowIso={now.toISOString()}
      urlMode={urlMode}
      urlDay={urlDay}
      hrefs={{
        weekPrefix: "/schedule?view=group&week=",
        dayPrefix: "/schedule?view=group&mode=day&day=",
        thisWeek: "/schedule?view=group",
        today: "/schedule?view=group&mode=day",
      }}
    />
  );
}
