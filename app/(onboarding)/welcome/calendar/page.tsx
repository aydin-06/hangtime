import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { BusyArt, SourceIcon } from "@/components/onboarding/CalendarIcons";
import { WelcomeHeading } from "@/components/onboarding/parts";
import { requireJoined } from "@/lib/auth";
import { calendarConfigured } from "@/lib/calendar/sync";
import type { CalendarSource } from "@/lib/onboarding";

const ROWS: { source: CalendarSource; name: string; line: string; best?: boolean; link?: boolean }[] = [
  { source: "google", name: "Google Calendar", line: "Paste a private link. Updates itself.", best: true, link: true },
  { source: "apple", name: "Apple Calendar", line: "iPhone, iPad or Mac. Updates itself.", link: true },
  { source: "outlook", name: "Outlook", line: "outlook.com or Office. Updates itself.", link: true },
  { source: "screenshot", name: "Screenshot", line: "A photo of a class schedule. We read it in." },
  { source: "paint", name: "Paint my week", line: "Tap the hours you're busy, by hand." },
];

export default async function PickCalendarPage() {
  await requireJoined("/welcome/calendar");
  // With calendar import switched off, only the two ways that don't need it are offered.
  const rows = calendarConfigured() ? ROWS : ROWS.filter((r) => !r.link);

  return (
    <div className="flex flex-1 flex-col">
      <WelcomeHeading title="Add your busy times" help="Pick where your schedule lives. You can add more than one later." />

      <div className="mt-4 flex items-center gap-3">
        <BusyArt />
        <p className="text-[0.8125rem] leading-snug text-muted-foreground">
          Friends see <strong className="text-ink">busy</strong>, not what you&apos;re doing, unless you choose to share details.
        </p>
      </div>

      <ul className="mt-4 space-y-2.5">
        {rows.map((r) => (
          <li key={r.source}>
            <Link
              href={`/welcome/calendar/${r.source}`}
              className="flex min-h-16 items-center gap-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] px-3.5 py-2 text-ink no-underline transition-colors duration-150 hover:bg-sand"
            >
              <span className="flex size-10 shrink-0 items-center justify-center">
                <SourceIcon source={r.source} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-semibold">
                  {r.name}
                  {r.best && <span className="rounded-full bg-[#DCE8DF] px-2 py-0.5 text-[0.6875rem] font-bold text-cypress">Best</span>}
                </span>
                <span className="block text-[0.8125rem] text-muted-foreground">{r.line}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-auto pt-6 text-center text-[0.8125rem] text-muted-foreground">Not sure? Paint my week takes about a minute.</p>
    </div>
  );
}
