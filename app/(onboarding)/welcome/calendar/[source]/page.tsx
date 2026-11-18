import Link from "next/link";
import { notFound } from "next/navigation";
import { LinkSourceStep } from "@/components/onboarding/LinkSourceStep";
import { WELCOME_PRIMARY, WelcomeHeading } from "@/components/onboarding/parts";
import { ScreenshotImport } from "@/components/availability/ScreenshotImport";
import { WeekGrid } from "@/components/availability/WeekGrid";
import { requireJoined } from "@/lib/auth";
import { getMySchedule } from "@/lib/data";
import { isCalendarSource } from "@/lib/onboarding";
import { weekStartKey } from "@/lib/time";

export default async function CalendarSourcePage({ params }: { params: Promise<{ source: string }> }) {
  const { source } = await params;
  if (!isCalendarSource(source)) notFound();
  const { userId, profile } = await requireJoined(`/welcome/calendar/${source}`);

  if (source === "google" || source === "apple" || source === "outlook") {
    return <LinkSourceStep source={source} includeTitles={profile.share_details} />;
  }

  const { blocks } = await getMySchedule(userId);
  const weekly = blocks.map((b) => ({ day: b.day_of_week, start: b.start_min, end: b.end_min, label: b.label }));

  if (source === "screenshot") {
    return (
      <div className="space-y-4">
        <WelcomeHeading title="Read in a screenshot" help="Choose a picture of your schedule. You check every block before anything is saved." />
        <ScreenshotImport currentWeekly={weekly} thisWeek={weekStartKey(new Date())} afterApproveHref="/welcome/calendar/done?via=screenshot" />
      </div>
    );
  }

  // Paint my week: the weekly grid saves as you go.
  return (
    <div className="flex flex-1 flex-col">
      <WelcomeHeading title="Paint your usual week" help="Tap or drag over the hours you're usually busy." className="mb-4" />
      <WeekGrid initialBlocks={weekly} />
      <div className="mt-auto pt-6">
        <Link href="/welcome/calendar/done?via=paint" className={WELCOME_PRIMARY}>
          Done
        </Link>
      </div>
    </div>
  );
}
