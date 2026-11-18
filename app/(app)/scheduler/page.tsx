import type { Metadata } from "next";
import Link from "next/link";
import { formatInTimeZone } from "date-fns-tz";
import { AskInput } from "@/components/home/AskInput";
import { NewMemberBanner } from "@/components/home/NewMemberBanner";
import { PlanCard } from "@/components/plans/PlanCard";
import { requireMember } from "@/lib/auth";
import { findFreeWindows, type FreeWindow } from "@/lib/availability";
import { HEAT_STEPS, heatStep } from "@/lib/colors";
import { getAvailabilityData, getCalendarImports, getMembers, getMySchedule, getPlaces, getPlans } from "@/lib/data";
import { publicEnv } from "@/lib/env";
import { SCHEDULER_NAME, schedulerHeading } from "@/lib/names";
import { planWhere, splitPlans } from "@/lib/plans";
import {
  TZ,
  fmtTime,
  fmtTimeSpan,
  ptDateKey,
  ptToDate,
  spokenCount,
  spokenTime,
} from "@/lib/time";

export const metadata: Metadata = { title: SCHEDULER_NAME };

const HOUR = 3_600_000;

/** Prefer a 7 PM start when the window allows it; otherwise start at the window start. */
function suggestSlot(w: FreeWindow) {
  const key = ptDateKey(w.start);
  const evening = ptToDate(key, 19 * 60);
  const start = evening >= w.start && new Date(evening.getTime() + 2 * HOUR) <= w.end ? evening : w.start;
  const end = new Date(Math.min(start.getTime() + 2 * HOUR, w.end.getTime()));
  return { date: key, start: formatInTimeZone(start, TZ, "HH:mm"), end: formatInTimeZone(end, TZ, "HH:mm") };
}

function headline(name: string, top: FreeWindow | undefined, now: Date, hasBlocks: boolean) {
  if (!top) {
    return hasBlocks
      ? `Hey ${name}. Nothing lines up yet this week.`
      : `Hey ${name}. Paint your week and I'll find the best times.`;
  }
  const n = top.freeMemberIds.length;
  const day = ptDateKey(top.start) === ptDateKey(now) ? "" : `${formatInTimeZone(top.start, TZ, "EEEE")} `;
  const subject = n === 1 ? "One of you is" : `${spokenCount(n)} of you are`;
  return `Hey ${name}. ${subject} free ${day}at ${spokenTime(top.start)}.`;
}

export default async function HomePage() {
  const { userId, profile } = await requireMember("/scheduler");
  const now = new Date();
  const weekOut = new Date(now.getTime() + 7 * 24 * HOUR);

  const [members, data, plans, places, mine, imports] = await Promise.all([
    getMembers(),
    getAvailabilityData(now, weekOut),
    getPlans(),
    getPlaces(),
    getMySchedule(userId),
    getCalendarImports(),
  ]);

  const minPeople = Math.max(1, Math.min(3, members.length));
  const windows = findFreeWindows({ from: now, to: weekOut, minPeople, minDurationMin: 60 }, data).slice(0, 3);
  const nameById = new Map(members.map((m) => [m.id, m.display_name]));
  const membersById = new Map(members.map((m) => [m.id, m]));
  const placesById = new Map(places.map((p) => [p.id, p]));
  const upcoming = splitPlans(plans, now).upcoming.filter((p) => p.status !== "cancelled").slice(0, 3);
  const firstName = profile.display_name.split(" ")[0];

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="page-title max-lg:sr-only">{schedulerHeading(publicEnv.appName)}</h1>
        <p className="text-sm font-medium text-muted-foreground">
          {formatInTimeZone(now, TZ, "EEEE, MMMM d")}
        </p>
        <p className="font-display text-2xl leading-tight">
          {headline(firstName, windows[0], now, mine.blocks.length > 0 || mine.conflicts.length > 0 || imports.length > 0)}
        </p>
      </header>

      {mine.blocks.length === 0 && mine.conflicts.length === 0 && imports.length === 0 && <NewMemberBanner />}

      <section aria-labelledby="up-heading" className="space-y-2.5">
        <h2
          id="up-heading"
          className="font-sans text-[0.8125rem] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
        >
          Coming up
        </h2>
        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-5 text-center">
            <p className="font-display text-xl">Nothing planned yet</p>
            <Link
              href="/plans/new"
              className="mt-3 inline-flex h-11 items-center rounded-full bg-cypress px-5 text-sm font-semibold text-white no-underline"
            >
              New plan
            </Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {upcoming.map((p) => (
              <li key={p.id}>
                <PlanCard
                  plan={p}
                  where={planWhere(p, placesById)}
                  membersById={membersById}
                  meId={userId}
                  showRsvp
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="best-heading" className="space-y-2.5">
        <h2
          id="best-heading"
          className="font-sans text-[0.8125rem] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
        >
          Best times this week
        </h2>
        {windows.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted-foreground">
            No window where {minPeople} or more of you are free for an hour. Paint your busy times on the
            Schedule tab, or ask friends to.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {windows.map((w) => {
              const free = w.freeMemberIds.length;
              const step = heatStep(free, members.length);
              const notFree = members.filter((m) => !w.freeMemberIds.includes(m.id));
              const today = ptDateKey(w.start) === ptDateKey(now);
              const day = today ? "Today" : formatInTimeZone(w.start, TZ, "EEE");
              const when = `${day} · ${fmtTimeSpan(w.start, w.end)}`;
              const who =
                notFree.length === 0
                  ? "Everyone is free"
                  : notFree.length <= 2
                    ? `Everyone but ${notFree.map((m) => nameById.get(m.id)).join(" and ")}`
                    : `${free} free, ${notFree.length} busy`;
              const slot = suggestSlot(w);
              return (
                <li
                  key={w.start.toISOString()}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-surface py-3 pl-3.5 pr-3 shadow-[0_1px_2px_rgba(30,42,38,.06)]"
                >
                  <div
                    className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl font-semibold leading-none"
                    style={{ background: HEAT_STEPS[step], color: step >= 3 ? "#FFFFFF" : "#1E2A26" }}
                    aria-hidden
                  >
                    <span className="text-lg">{free}</span>
                    <span className="text-[0.625rem] font-medium">of {members.length}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{when}</p>
                    <p className="truncate text-[0.8125rem] text-muted-foreground">
                      {who}
                      <span className="sr-only">
                        . {free} of {members.length} free, starting {fmtTime(w.start)}
                      </span>
                    </p>
                  </div>
                  <Link
                    href={`/plans/new?date=${slot.date}&start=${slot.start}&end=${slot.end}`}
                    aria-label={`Plan something ${when}`}
                    className="inline-flex h-11 items-center rounded-full bg-cypress px-4 text-sm font-semibold text-white no-underline transition-colors duration-150 hover:bg-cypress/90"
                  >
                    Plan
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="sticky bottom-4 z-10 hidden pt-2 lg:block">
        <AskInput appName={publicEnv.appName} />
      </div>
    </div>
  );
}
