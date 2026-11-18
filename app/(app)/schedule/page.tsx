import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { GroupCalendar } from "@/components/availability/GroupCalendar";
import { SegmentedLinks } from "@/components/availability/SegmentedLinks";
import { requireMember } from "@/lib/auth";
import { getAvailabilityData, getCalendarPlans, getMembers } from "@/lib/data";
import { serializeAvailability } from "@/lib/availability-serial";
import { meRedirectFor } from "@/lib/schedule-links";
import { addDaysKey, ptToDate, todayKey, weekStartKey } from "@/lib/time";

export const metadata: Metadata = { title: "Schedule" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function SchedulePage({ searchParams }: { searchParams: SearchParams }) {
  const { userId } = await requireMember("/schedule");
  const sp = await searchParams;
  // The old Mine side moved to My schedule; old /schedule?view=mine links keep their tab, mode and week.
  if (first(sp.view) === "mine") permanentRedirect(meRedirectFor(sp));

  const heading = <ScheduleHeading />;

  return (
    <div className="space-y-6">
      {/* The heading sits on the calendar's title line, beside the week arrows. */}
      <Group weekParam={first(sp.week)} modeParam={first(sp.mode)} dayParam={first(sp.day)} meId={userId} heading={heading} />
    </div>
  );
}

/** The page title and the Group / Mine switch (Group first). */
function ScheduleHeading() {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
      <h1 className="page-title max-lg:sr-only">Schedule</h1>
      <div className="lg:w-56">
        <SegmentedLinks
          label="Schedule view"
          active="group"
          items={[
            { key: "group", label: "Group", href: "/schedule" },
            { key: "mine", label: "Mine", href: "/schedule/me" },
          ]}
        />
      </div>
    </div>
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
