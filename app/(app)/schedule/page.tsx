import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { Plus } from "lucide-react";
import { BestTimes } from "@/components/availability/BestTimes";
import { GroupCalendar } from "@/components/availability/GroupCalendar";
import { Button } from "@/components/ui/button";
import { CalendarPen } from "@/components/ui/calendar-pen";
import { requireMember } from "@/lib/auth";
import { findFreeWindows } from "@/lib/availability";
import { serializeAvailability } from "@/lib/availability-serial";
import { bestTimeCards } from "@/lib/best-times";
import { getAvailabilityData, getCalendarPlans, getMembers } from "@/lib/data";
import { meRedirectFor } from "@/lib/schedule-links";
import { addDaysKey, ptToDate, todayKey, weekStartKey } from "@/lib/time";

export const metadata: Metadata = { title: "Plan" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 3_600_000;

/**
 * The Plan tab: finding a time. A way to start a plan at the top, the best free windows, everyone's availability
 * on the group calendar, and a way to update your own availability at the bottom. (Setting your own busy times
 * lives on /schedule/me.)
 */
export default async function PlanPage({ searchParams }: { searchParams: SearchParams }) {
  const { userId } = await requireMember("/schedule");
  const sp = await searchParams;
  // Old /schedule?view=mine links keep working: they go to My schedule, with their tab, mode and week.
  if (first(sp.view) === "mine") permanentRedirect(meRedirectFor(sp));

  const now = new Date();
  const thisWeek = weekStartKey(now);
  // ?mode=day&day=YYYY-MM-DD shows that day (today without `day`); a `day` also decides which week to load.
  const modeParam = first(sp.mode);
  const urlMode = modeParam === "day" ? "day" : modeParam === "week" ? "week" : null;
  const dayParam = first(sp.day);
  const urlDay = dayParam && DATE_RE.test(dayParam) ? dayParam : null;
  const weekParam = first(sp.week);
  const week = urlDay ? weekStartKey(ptToDate(urlDay, 720)) : weekParam && DATE_RE.test(weekParam) ? weekStartKey(ptToDate(weekParam, 720)) : thisWeek;
  const from = ptToDate(week, 0);
  const to = ptToDate(addDaysKey(week, 7), 0);
  const weekOut = new Date(now.getTime() + 7 * DAY_MS);

  const [data, members, plans, soon] = await Promise.all([
    getAvailabilityData(from, to),
    getMembers(),
    getCalendarPlans(from, to),
    getAvailabilityData(now, weekOut), // for the best times, which always look at the next seven days
  ]);

  const minPeople = Math.max(1, Math.min(3, members.length));
  const windows = findFreeWindows({ from: now, to: weekOut, minPeople, minDurationMin: 60 }, soon).slice(0, 3);
  const cards = bestTimeCards(windows, members.map((m) => ({ id: m.id, name: m.display_name })), now);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3 max-lg:justify-end">
        <h1 className="page-title max-lg:sr-only">Plan</h1>
        <Button asChild>
          <Link href="/plans/new">
            <Plus /> New plan
          </Link>
        </Button>
      </header>

      <BestTimes cards={cards} />

      <GroupCalendar
        data={serializeAvailability(data)}
        members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))}
        meId={userId}
        plans={plans}
        weekStart={week}
        todayKey={todayKey(now)}
        nowIso={now.toISOString()}
        urlMode={urlMode}
        urlDay={urlDay}
        hrefs={{
          weekPrefix: "/schedule?week=",
          dayPrefix: "/schedule?mode=day&day=",
          thisWeek: "/schedule",
          today: "/schedule?mode=day",
        }}
      />

      <div className="pt-2">
        <Button asChild variant="outline" className="w-full lg:w-auto">
          <Link href="/schedule/me">
            <CalendarPen /> Update my schedule
          </Link>
        </Button>
      </div>
    </div>
  );
}
