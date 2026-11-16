import type { Metadata } from "next";
import Link from "next/link";
import { CalendarConnect } from "@/components/availability/CalendarConnect";
import { ConflictsSection } from "@/components/availability/ConflictForm";
import { Heatmap } from "@/components/availability/Heatmap";
import { WeekGrid } from "@/components/availability/WeekGrid";
import { requireMember } from "@/lib/auth";
import { calendarConfigured } from "@/lib/calendar/sync";
import { getAvailabilityData, getCalendarImports, getMembers, getMySchedule } from "@/lib/data";
import { serializeAvailability } from "@/lib/availability-serial";
import { addDaysKey, ptToDate, todayKey, weekStartKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Schedule" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function SchedulePage({ searchParams }: { searchParams: SearchParams }) {
  const { userId, profile } = await requireMember("/schedule");
  const sp = await searchParams;
  const view = first(sp.view) === "group" ? "group" : "mine";

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <h1 className="page-title">Schedule</h1>
        <nav aria-label="Schedule view" className="flex rounded-full bg-sand p-1">
          {(
            [
              ["mine", "Mine", "/schedule"],
              ["group", "Group", "/schedule?view=group"],
            ] as const
          ).map(([key, label, href]) => (
            <Link
              key={key}
              href={href}
              scroll={false}
              aria-current={view === key ? "page" : undefined}
              className={cn(
                "flex min-h-10 flex-1 items-center justify-center rounded-full px-5 text-[0.95rem] font-semibold transition-colors duration-150",
                view === key ? "bg-surface text-ink shadow-[0_1px_2px_rgba(30,42,38,.12)]" : "text-muted-foreground hover:text-ink",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
      </header>

      {view === "mine" ? (
        <Mine userId={userId} share={profile.share_details} />
      ) : (
        <Group weekParam={first(sp.week)} />
      )}
    </div>
  );
}

async function Mine({ userId, share }: { userId: string; share: boolean }) {
  const [{ blocks, conflicts }, imports] = await Promise.all([getMySchedule(userId), getCalendarImports()]);
  return (
    <div className="space-y-8">
      <CalendarConnect sources={imports} configured={calendarConfigured()} />

      <section aria-labelledby="weekly-heading" className="space-y-3">
        <div>
          <h2 id="weekly-heading" className="text-xl">
            Your weekly times
          </h2>
          <p className="text-sm text-muted-foreground">
            Paint classes, practice and other things that repeat every week. These stay yours even if you import a calendar.
          </p>
        </div>
        <WeekGrid
          initialShare={share}
          initialBlocks={blocks.map((b) => ({
            day: b.day_of_week,
            start: b.start_min,
            end: b.end_min,
            label: b.label,
          }))}
        />
      </section>

      <ConflictsSection initial={conflicts} />
    </div>
  );
}

async function Group({ weekParam }: { weekParam?: string }) {
  const now = new Date();
  const thisWeek = weekStartKey(now);
  const week =
    weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam)
      ? weekStartKey(ptToDate(weekParam, 720))
      : thisWeek;
  const from = ptToDate(week, 0);
  const to = ptToDate(addDaysKey(week, 7), 0);

  const [data, members] = await Promise.all([getAvailabilityData(from, to), getMembers()]);

  return (
    <Heatmap
      data={serializeAvailability(data)}
      members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color }))}
      weekStart={week}
      todayKey={todayKey(now)}
      nowIso={now.toISOString()}
      prevHref={`/schedule?view=group&week=${addDaysKey(week, -7)}`}
      nextHref={`/schedule?view=group&week=${addDaysKey(week, 7)}`}
      thisWeekHref="/schedule?view=group"
    />
  );
}
