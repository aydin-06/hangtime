"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CalendarDayView } from "@/components/availability/CalendarDayView";
import { FilterChip, MinFreeSlider, PeopleFilter } from "@/components/availability/CalendarControls";
import { CalendarWeekView, type CalendarPerson, type CalendarViewData } from "@/components/availability/CalendarWeekView";
import { FreeBlockSheet } from "@/components/availability/FreeBlockSheet";
import { useCalendarPrefs } from "@/components/availability/useCalendarPrefs";
import { Button } from "@/components/ui/button";
import { buildSlots, computeSlotAvailability } from "@/lib/availability";
import { deserializeAvailability, type SerializedAvailability } from "@/lib/availability-serial";
import { effectiveMinFree, everythingHidden, visiblePlansFor, type CalendarMode } from "@/lib/calendar-prefs";
import { layoutPlans, mergeFreeBlocks, planIntervals, type FreeBlock } from "@/lib/group-blocks";
import { addDaysKey, fmtDateKey, fmtWeekRange, ptToDate } from "@/lib/time";
import type { CalendarPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

export type { CalendarPerson };

/** Plain strings, because functions can't be passed from a server component to this client one. */
export type CalendarHrefs = {
  weekPrefix: string; // + a Monday, yyyy-MM-dd
  dayPrefix: string; // + a day, yyyy-MM-dd
  thisWeek: string;
  today: string; // the day view for today
};

/**
 * The group calendar: free time as merged tiles with faces, plans on top in their colours, controls,
 * and a day view. The week or day shown, and the selected day, follow the address: an explicit
 * `mode` wins, then the saved choice, then the week.
 */
export function GroupCalendar({
  data,
  members,
  meId,
  plans,
  weekStart,
  todayKey,
  nowIso,
  urlMode = null,
  urlDay = null,
  hrefs,
  heading,
  variant = "full",
}: {
  data: SerializedAvailability;
  members: CalendarPerson[];
  meId: string;
  plans: CalendarPlan[]; // proposed and confirmed plans overlapping this week
  weekStart: string; // Monday, yyyy-MM-dd
  todayKey: string;
  nowIso: string;
  urlMode?: CalendarMode | null; // `mode` in the address, if any
  urlDay?: string | null; // `day` in the address, if any
  hrefs: CalendarHrefs;
  /** An optional title the page renders, placed on the title line before the week controls. */
  heading?: React.ReactNode;
  /**
   * "plansOnly" is the Overview's "This week's plans": no free tiles, no slider, no People button, no
   * Week / Day switch and plain day headers; it draws confirmed and proposed plans exactly as the group calendar
   * does, with two small chips (Confirmed, Proposed, both on, not remembered) to hide either kind.
   */
  variant?: "full" | "plansOnly";
}) {
  const only = variant === "plansOnly";
  // The Overview's two chips. They are plain state: not saved, so each visit starts with both on.
  const [shown, setShown] = useState({ confirmed: true, proposed: true });
  const [selected, setSelected] = useState<string[]>([]);
  const [savedPrefs, setPrefs] = useCalendarPrefs();
  const prefs = useMemo(() => (only ? { ...savedPrefs, free: false, confirmed: shown.confirmed, proposed: shown.proposed } : savedPrefs), [only, savedPrefs, shown]);
  const [picked, setPicked] = useState<FreeBlock | null>(null);
  // What the person chose on this page. It only counts while the address it was made on is still
  // current, so the week arrows and shared links always win after navigating.
  const nav = `${weekStart}|${urlMode ?? ""}|${urlDay ?? ""}`;
  const [chosen, setChosen] = useState<{ nav: string; mode?: CalendarMode; day?: string } | null>(null);
  const live = chosen && chosen.nav === nav ? chosen : null;

  const people = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const ids = useMemo(() => (selected.length > 0 ? selected : members.map((m) => m.id)), [selected, members]);
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, d) => addDaysKey(weekStart, d)), [weekStart]);

  const mode: CalendarMode = only ? "week" : (live?.mode ?? urlMode ?? prefs.mode);
  const inWeek = (k: string | null | undefined): k is string => !!k && days.includes(k);
  const day = (inWeek(live?.day) ? live.day : null) ?? (inWeek(urlDay) ? urlDay : null) ?? (days.includes(todayKey) ? todayKey : weekStart);

  // Plans drawn under the current filters. A visible plan hides the free time under it; a plan type
  // that is filtered off is not drawn and no longer hides anything.
  const visiblePlans = useMemo(() => visiblePlansFor(plans, prefs), [plans, prefs]);
  const planById = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);
  const pieces = useMemo(
    () => layoutPlans(visiblePlans.map((p) => ({ id: p.id, start: new Date(p.startsAt), end: new Date(p.endsAt) }))),
    [visiblePlans],
  );

  // The same slots the old heatmap used, limited to the selected people, then merged into blocks.
  const blocks = useMemo(() => {
    if (only) return []; // the Plans page's calendar draws no free time
    const slots = computeSlotAvailability(
      buildSlots(ptToDate(weekStart, 0), ptToDate(addDaysKey(weekStart, 7), 0), { includePast: true, now }),
      deserializeAvailability(data),
      ids,
    );
    return mergeFreeBlocks(slots, planIntervals(visiblePlans));
  }, [data, weekStart, ids, now, visiblePlans, only]);

  const minFree = effectiveMinFree(prefs.minFree, ids.length);
  const hidden = everythingHidden(prefs);

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  // Switching in place keeps the same week and updates the address without a server round trip.
  const replaceUrl = (url: string) => window.history.replaceState(null, "", url);
  function showWeek() {
    setChosen({ nav, mode: "week", day });
    setPrefs({ mode: "week" });
    replaceUrl(`${hrefs.weekPrefix}${weekStart}`);
  }
  function showDay(k: string) {
    setChosen({ nav, mode: "day", day: k });
    setPrefs({ mode: "day" });
    replaceUrl(`${hrefs.dayPrefix}${k}`);
  }

  const viewData: CalendarViewData = {
    blocks,
    showFree: prefs.free,
    pieces,
    planById,
    people,
    total: ids.length,
    minFree,
    meId,
    now,
    picked,
    onPick: setPicked,
  };

  const prevHref = mode === "day" ? `${hrefs.dayPrefix}${addDaysKey(day, -7)}` : `${hrefs.weekPrefix}${addDaysKey(weekStart, -7)}`;
  const nextHref = mode === "day" ? `${hrefs.dayPrefix}${addDaysKey(day, 7)}` : `${hrefs.weekPrefix}${addDaysKey(weekStart, 7)}`;

  return (
    <div className="space-y-4">
      {/* Title line. Desktop: heading, Week / Day, then the arrows at the right. Phones: heading, then Week / Day and the arrows on one line. */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
        {heading && <div className="shrink-0">{heading}</div>}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 lg:flex-1 lg:flex-nowrap">
          {only ? <span /> : <ModeSwitch mode={mode} onWeek={showWeek} onDay={() => showDay(day)} />}
          <Nav
            label={mode === "day" ? fmtDateKey(day, "EEE, MMM d") : fmtWeekRange(weekStart)}
            prevHref={prevHref}
            nextHref={nextHref}
            prevLabel={mode === "day" ? "Previous week, same day" : "Previous week"}
            nextLabel={mode === "day" ? "Next week, same day" : "Next week"}
            jumpHref={mode === "day" ? hrefs.today : hrefs.thisWeek}
            jumpLabel={mode === "day" ? "Today" : "This week"}
          />
        </div>
      </div>

      {only && (
        <div role="group" aria-label="Show plans" className="flex items-center gap-2">
          <FilterChip kind="confirmed" label="Confirmed" on={shown.confirmed} onToggle={() => setShown((s) => ({ ...s, confirmed: !s.confirmed }))} />
          <FilterChip kind="proposed" label="Proposed" on={shown.proposed} onToggle={() => setShown((s) => ({ ...s, proposed: !s.proposed }))} />
        </div>
      )}

      {!only && (
        <>
      {/* Controls: one quiet row. It scrolls sideways on phones. */}
      <div role="group" aria-label="Calendar controls" className="-mx-5 flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:overflow-visible lg:px-0">
        <span className="shrink-0 pr-1 text-[0.8125rem] font-semibold text-muted-foreground">Show</span>
        <FilterChip kind="free" label="Free time" on={prefs.free} onToggle={() => setPrefs({ free: !prefs.free })} />
        <MinFreeSlider value={minFree} max={ids.length} disabled={!prefs.free} onChange={(v) => setPrefs({ minFree: v })} />
        <span aria-hidden className="mx-1 hidden h-[22px] w-px shrink-0 bg-line lg:block" />
        <FilterChip kind="confirmed" label="Confirmed plans" on={prefs.confirmed} onToggle={() => setPrefs({ confirmed: !prefs.confirmed })} />
        <FilterChip kind="proposed" label="Proposed plans" on={prefs.proposed} onToggle={() => setPrefs({ proposed: !prefs.proposed })} />
        <span className="shrink-0 lg:ml-auto">
          <PeopleFilter members={members} selected={selected} onToggle={toggle} onClear={() => setSelected([])} />
        </span>
      </div>
        </>
      )}

      {hidden ? (
        <div className="flex min-h-48 items-center justify-center rounded-[10px] bg-sand px-4 text-center text-sm text-muted-foreground">
          {only ? "Both kinds of plan are hidden. Turn Confirmed or Proposed on above." : "Everything is hidden. Turn something on above."}
        </div>
      ) : mode === "day" ? (
        <CalendarDayView data={viewData} days={days} day={day} todayKey={todayKey} onSelectDay={showDay} />
      ) : (
        <CalendarWeekView
          data={viewData}
          days={days}
          todayKey={todayKey}
          dayHrefPrefix={hrefs.dayPrefix}
          onOpenDay={showDay}
          plainHeaders={only}
          emptyState={only && plans.length === 0 ? { message: "No plans this week.", href: "/schedule", label: "Find a time" } : undefined}
        />
      )}

      {!only && !hidden && mode === "week" && prefs.free && blocks.length === 0 && pieces.length === 0 && (
        <p className="text-center text-sm text-muted-foreground">Nobody has shared free time this week.</p>
      )}

      {!only && <FreeBlockSheet block={picked} total={ids.length} people={people} now={now} onClose={() => setPicked(null)} />}
    </div>
  );
}

/** Week / Day. 44 px tall on phones. */
function ModeSwitch({ mode, onWeek, onDay }: { mode: CalendarMode; onWeek: () => void; onDay: () => void }) {
  const item = (on: boolean) =>
    cn(
      "flex min-h-11 items-center justify-center rounded-full px-3 text-sm font-semibold transition-colors duration-150 lg:min-h-9 lg:px-4",
      on ? "bg-surface text-ink shadow-[0_1px_2px_rgba(30,42,38,.12)]" : "text-muted-foreground hover:text-ink",
    );
  return (
    <div role="group" aria-label="Calendar view" className="flex rounded-full bg-sand p-1">
      <button type="button" aria-pressed={mode === "week"} onClick={onWeek} className={item(mode === "week")}>
        Week
      </button>
      <button type="button" aria-pressed={mode === "day"} onClick={onDay} className={item(mode === "day")}>
        Day
      </button>
    </div>
  );
}

/** Previous, the range (or the day) with a jump link, next. */
function Nav({
  label,
  prevHref,
  nextHref,
  prevLabel,
  nextLabel,
  jumpHref,
  jumpLabel,
}: {
  label: string;
  prevHref: string;
  nextHref: string;
  prevLabel: string;
  nextLabel: string;
  jumpHref: string;
  jumpLabel: string;
}) {
  return (
    <div className="ml-auto flex items-center gap-1.5 lg:gap-2">
      <Button asChild variant="outline" size="icon" aria-label={prevLabel}>
        <Link href={prevHref} scroll={false}>
          <ChevronLeft />
        </Link>
      </Button>
      <div className="min-w-[5.5rem] text-center leading-tight lg:min-w-24">
        <p className="text-sm font-semibold lg:text-base">{label}</p>
        <Link href={jumpHref} scroll={false} className="text-xs text-cypress underline-offset-4 hover:underline lg:text-sm">
          {jumpLabel}
        </Link>
      </div>
      <Button asChild variant="outline" size="icon" aria-label={nextLabel}>
        <Link href={nextHref} scroll={false}>
          <ChevronRight />
        </Link>
      </Button>
    </div>
  );
}
