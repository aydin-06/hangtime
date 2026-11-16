"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { FaceStack } from "@/components/availability/FaceStack";
import { FreeBlockSheet } from "@/components/availability/FreeBlockSheet";
import { FilterChip, MinFreeSlider, PeopleFilter } from "@/components/availability/CalendarControls";
import { PlanBlock } from "@/components/availability/PlanBlock";
import { useCalendarPrefs } from "@/components/availability/useCalendarPrefs";
import { Button } from "@/components/ui/button";
import { buildSlots, computeSlotAvailability } from "@/lib/availability";
import { effectiveMinFree, everythingHidden, isFaded, visiblePlansFor } from "@/lib/calendar-prefs";
import { deserializeAvailability, type SerializedAvailability } from "@/lib/availability-serial";
import { HEAT_STEPS, heatStep } from "@/lib/colors";
import {
  SCALE,
  TILE_GAP,
  blockRange,
  freeLabel,
  layoutPlans,
  mergeFreeBlocks,
  orderFaces,
  planIntervals,
  tileContent,
  type FreeBlock,
} from "@/lib/group-blocks";
import { DAY_NAMES, DAY_NAMES_LONG, GRID_END_MIN, GRID_START_MIN, addDaysKey, fmtDateKey, fmtWeekRange, ptToDate } from "@/lib/time";
import type { CalendarPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

export type CalendarPerson = { id: string; name: string; color: string; avatarUrl?: string | null };

const HOURS = Array.from({ length: (GRID_END_MIN - GRID_START_MIN) / 60 }, (_, i) => GRID_START_MIN / 60 + i); // 8..23
const DAY_HOURS = (GRID_END_MIN - GRID_START_MIN) / 60; // 16

/** "4 PM" on desktop, "4p" on phones. */
function hourText(h: number, compact: boolean) {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return compact ? `${h12}${h < 12 ? "a" : "p"}` : `${h12} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * The group's week: one merged tile for each stretch where the same people are free, with their
 * faces. (Plans, controls and the day view are added in later steps.)
 */
export function GroupCalendar({
  data,
  members,
  meId,
  plans,
  weekStart,
  todayKey,
  nowIso,
  prevHref,
  nextHref,
  thisWeekHref,
  dayHrefPrefix,
  heading,
}: {
  data: SerializedAvailability;
  members: CalendarPerson[];
  meId: string;
  plans: CalendarPlan[]; // proposed and confirmed plans overlapping this week
  weekStart: string; // Monday, yyyy-MM-dd
  todayKey: string;
  nowIso: string;
  prevHref: string;
  nextHref: string;
  thisWeekHref: string;
  /** A day header links to this prefix plus its date. A string, because functions can't cross to the client. */
  dayHrefPrefix: string;
  /** The page title and the Mine / Group switch, rendered by the page and placed on the title line. */
  heading: React.ReactNode;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [prefs, setPrefs] = useCalendarPrefs();
  const [picked, setPicked] = useState<FreeBlock | null>(null);
  const people = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const ids = useMemo(() => (selected.length > 0 ? selected : members.map((m) => m.id)), [selected, members]);
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, d) => addDaysKey(weekStart, d)), [weekStart]);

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
    const slots = computeSlotAvailability(
      buildSlots(ptToDate(weekStart, 0), ptToDate(addDaysKey(weekStart, 7), 0), { includePast: true, now }),
      deserializeAvailability(data),
      ids,
    );
    return mergeFreeBlocks(slots, planIntervals(visiblePlans));
  }, [data, weekStart, ids, now, visiblePlans]);

  const minFree = effectiveMinFree(prefs.minFree, ids.length);
  const hidden = everythingHidden(prefs);
  const nameOf = (id: string) => people.get(id)?.name ?? "";

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const columns = "grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] gap-[3px] lg:grid-cols-[2.75rem_repeat(7,minmax(0,1fr))]";

  return (
    <div className="space-y-4">
      {/* Title line. Desktop: heading, then the week arrows and range at the right. Phones: heading, then the arrows. */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
        <div className="shrink-0">{heading}</div>
        <div className="flex items-center justify-between gap-3 lg:flex-1 lg:justify-end">
          <WeekNav range={fmtWeekRange(weekStart)} prevHref={prevHref} nextHref={nextHref} thisWeekHref={thisWeekHref} />
        </div>
      </div>

      {/* Controls: one quiet row. It scrolls sideways on phones. */}
      <div role="group" aria-label="Calendar controls" className="-mx-5 flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:overflow-visible lg:px-0">
        <span className="shrink-0 pr-1 text-[0.8125rem] font-semibold text-muted-foreground">Show</span>
        <FilterChip kind="free" label="Free time" on={prefs.free} onToggle={() => setPrefs({ free: !prefs.free })} />
        <MinFreeSlider
          value={minFree}
          max={ids.length}
          disabled={!prefs.free}
          onChange={(v) => setPrefs({ minFree: v })}
        />
        <span aria-hidden className="mx-1 hidden h-5 w-px shrink-0 bg-line lg:block" />
        <FilterChip kind="confirmed" label="Confirmed plans" on={prefs.confirmed} onToggle={() => setPrefs({ confirmed: !prefs.confirmed })} />
        <FilterChip kind="proposed" label="Proposed plans" on={prefs.proposed} onToggle={() => setPrefs({ proposed: !prefs.proposed })} />
        <span className="shrink-0 lg:ml-auto">
          <PeopleFilter members={members} selected={selected} onToggle={toggle} onClear={() => setSelected([])} />
        </span>
      </div>

      {hidden ? (
        <div className="flex min-h-48 items-center justify-center rounded-[10px] bg-sand px-4 text-center text-sm text-muted-foreground">
          Everything is hidden. Turn something on above.
        </div>
      ) : (
      /* --pph is pixels per hour: 32 on phones, 40 from 1024 px wide. Everything is positioned from it. */
      <div className="[--cascade:22%] [--pph:32px] lg:[--cascade:26%] lg:[--pph:40px]">
        <div className={cn(columns, "pb-1.5 text-center text-xs font-semibold text-muted-foreground")}>
          <span aria-hidden />
          {days.map((k, i) => (
            <Link
              key={k}
              href={`${dayHrefPrefix}${k}`}
              scroll={false}
              aria-label={`Open ${DAY_NAMES_LONG[i]} ${fmtDateKey(k, "MMMM d")} in the day view`}
              className={cn(
                "flex min-h-9 items-center justify-center rounded-lg px-0.5 text-[0.75rem] no-underline transition-colors duration-150 hover:bg-sand lg:text-[0.8125rem]",
                k === todayKey ? "text-terracotta-deep" : "text-muted-foreground",
              )}
            >
              <span>{DAY_NAMES[i]}</span>
              <span className="ml-1 font-bold">{k.slice(8).replace(/^0/, "")}</span>
            </Link>
          ))}
        </div>

        <div className={columns}>
          {/* hour labels */}
          <div aria-hidden className="relative" style={{ height: `calc(var(--pph) * ${DAY_HOURS})` }}>
            {HOURS.map((h, i) => (
              <span
                key={h}
                className={cn(
                  "absolute right-1.5 text-[0.6875rem] leading-none text-muted-foreground",
                  i === 0 ? "" : "-translate-y-1/2",
                  h % 2 !== 0 && "max-lg:hidden", // phones label every two hours
                )}
                style={{ top: `calc(var(--pph) * ${i})` }}
              >
                <span className="lg:hidden">{hourText(h, true)}</span>
                <span className="max-lg:hidden">{hourText(h, false)}</span>
              </span>
            ))}
          </div>

          {days.map((dateKey, dayIndex) => (
            <div
              key={dateKey}
              className="relative rounded-[10px] bg-sand"
              style={{ height: `calc(var(--pph) * ${DAY_HOURS})` }}
            >
              {(prefs.free ? blocks : [])
                .filter((b) => b.dateKey === dateKey)
                .map((b) => {
                  const free = b.freeIds.length;
                  const faded = isFaded(free, minFree);
                  const step = heatStep(free, ids.length);
                  const dur = (b.endMin - b.startMin) / 60;
                  const over = ptToDate(b.dateKey, b.endMin) <= now;
                  const isPicked = picked?.dateKey === b.dateKey && picked.startMin === b.startMin;
                  const onDesktop = tileContent(dur * SCALE.desktop - TILE_GAP, false);
                  const onPhone = tileContent(dur * SCALE.phone - TILE_GAP, true);
                  const faces = orderFaces(b.freeIds, meId, nameOf);
                  const label = `${DAY_NAMES_LONG[dayIndex]} ${blockRange(b)}, ${free} of ${ids.length} free`;
                  return (
                    <button
                      key={`${b.dateKey}-${b.startMin}`}
                      type="button"
                      aria-label={label}
                      title={label}
                      onClick={() => setPicked(b)}
                      className={cn(
                        "absolute inset-x-0 flex flex-col items-start overflow-hidden rounded-[7px] p-[3px] text-left outline-none transition-[filter] duration-150 hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ink lg:rounded-[9px] lg:p-1",
                        over && "opacity-55",
                      )}
                      style={{
                        top: `calc(var(--pph) * ${(b.startMin - GRID_START_MIN) / 60})`,
                        height: `calc(var(--pph) * ${dur} - ${TILE_GAP}px)`,
                        // Below the slider's number: quiet but still there, with its faces and label faded.
                        background: faded ? "#ECE5D7" : HEAT_STEPS[step],
                        color: faded ? "var(--muted-foreground)" : step === 4 ? "#FFFFFF" : "#1E2A26",
                        outline: isPicked ? "3px solid #1E2A26" : "none",
                        outlineOffset: 1,
                      }}
                    >
                      {onDesktop.faces && (
                        <span className={cn("max-lg:hidden", faded && "opacity-45")}>
                          <FaceStack ids={faces} people={people} compact={false} />
                        </span>
                      )}
                      {onDesktop.label && (
                        <span aria-hidden className="mt-1 text-[0.6875rem] font-semibold leading-tight max-lg:hidden">
                          {freeLabel(free, ids.length)}
                        </span>
                      )}
                      {onPhone.faces && (
                        <span className={cn("lg:hidden", faded && "opacity-45")}>
                          <FaceStack ids={faces} people={people} compact />
                        </span>
                      )}
                    </button>
                  );
                })}
              {pieces
                .filter((pc) => pc.dateKey === dateKey)
                .map((pc) => {
                  const plan = planById.get(pc.id);
                  return plan ? (
                    <PlanBlock key={`${pc.id}-${pc.dateKey}`} plan={plan} piece={pc} dayName={DAY_NAMES_LONG[dayIndex]} now={now} mode="week" />
                  ) : null;
                })}
            </div>
          ))}
        </div>
      </div>
      )}

      {!hidden && prefs.free && blocks.length === 0 && pieces.length === 0 && (
        <p className="text-center text-sm text-muted-foreground">Nobody has shared free time this week.</p>
      )}

      <FreeBlockSheet block={picked} total={ids.length} people={people} now={now} onClose={() => setPicked(null)} />
    </div>
  );
}

/** Previous, range with "This week", next. */
function WeekNav({ range, prevHref, nextHref, thisWeekHref }: { range: string; prevHref: string; nextHref: string; thisWeekHref: string }) {
  return (
    <div className="flex items-center gap-2">
      <Button asChild variant="outline" size="icon" aria-label="Previous week">
        <Link href={prevHref} scroll={false}>
          <ChevronLeft />
        </Link>
      </Button>
      <div className="min-w-24 text-center leading-tight">
        <p className="text-sm font-semibold lg:text-base">{range}</p>
        <Link href={thisWeekHref} scroll={false} className="text-xs text-cypress underline-offset-4 hover:underline lg:text-sm">
          This week
        </Link>
      </div>
      <Button asChild variant="outline" size="icon" aria-label="Next week">
        <Link href={nextHref} scroll={false}>
          <ChevronRight />
        </Link>
      </Button>
    </div>
  );
}
