import Link from "next/link";
import { redirect } from "next/navigation";
import { Check } from "lucide-react";
import { ShareToggle } from "@/components/availability/ShareToggle";
import { WeekGlance } from "@/components/onboarding/WeekGlance";
import { WELCOME_PRIMARY, WELCOME_TEXT_BUTTON, WelcomeHeading } from "@/components/onboarding/parts";
import { requireJoined } from "@/lib/auth";
import { getCalendarImports, getMySchedule, getWeekEdits } from "@/lib/data";
import { busyTimesText, glanceCount, glanceDays } from "@/lib/week-glance";
import { weekStartKey } from "@/lib/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const ADDED: Record<string, { title: string; line?: string; counts: boolean }> = {
  google: { title: "Google Calendar added", line: "Updates itself. Nothing else to do.", counts: true },
  apple: { title: "Apple Calendar added", line: "Updates itself. Nothing else to do.", counts: true },
  outlook: { title: "Outlook calendar added", line: "Updates itself. Nothing else to do.", counts: true },
  file: { title: "Calendar file added", line: "A snapshot from today. Upload again to refresh it.", counts: true },
  screenshot: { title: "Screenshot read in", counts: false },
  paint: { title: "Week painted", counts: false },
};

export default async function CalendarAddedPage({ searchParams }: { searchParams: SearchParams }) {
  const { userId, profile } = await requireJoined("/welcome/calendar/done");
  const sp = await searchParams;
  const via = Array.isArray(sp.via) ? sp.via[0] : sp.via;

  const week = weekStartKey(new Date());
  const [{ blocks, conflicts }, imports] = await Promise.all([getMySchedule(userId), getCalendarImports()]);
  // Nothing added: back to the list of ways to add one.
  if (blocks.length === 0 && conflicts.length === 0 && imports.length === 0) redirect("/welcome/calendar");

  const days = await getWeekEdits(userId, week, new Map(imports.map((c) => [c.id, c.name])));
  const glance = glanceDays(
    days,
    blocks.map((b) => ({ day: b.day_of_week, start: b.start_min, end: b.end_min, label: b.label })),
  );
  const added = (via && ADDED[via]) || { title: imports.length > 0 ? "Calendar added" : "Busy times added", counts: true };

  return (
    <div className="flex flex-1 flex-col">
      <WelcomeHeading
        title="This is your week"
        help={`Grey is busy. ${added.counts ? `We found ${busyTimesText(glanceCount(glance))}. ` : ""}Anything missing, like a club or a shift, you can paint in later.`}
      />

      <p className="mt-4 flex items-center gap-3 rounded-2xl bg-[#E8F0EA] p-3">
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#CFE0D4] text-cypress">
          <Check className="size-5" />
        </span>
        <span className="text-sm leading-snug">
          <b className="block">{added.title}</b>
          {added.line && <span className="text-muted-foreground">{added.line}</span>}
        </span>
      </p>

      <div className="mt-4">
        <WeekGlance weekStart={week} days={glance} />
      </div>

      <div className="mt-4">
        <ShareToggle initial={profile.share_details} />
      </div>

      <div className="mt-auto space-y-1 pt-6">
        <Link href="/welcome/tour/1" className={WELCOME_PRIMARY}>
          Looks right
        </Link>
        <Link href="/welcome/calendar" className={WELCOME_TEXT_BUTTON}>
          Add another calendar
        </Link>
      </div>
    </div>
  );
}
