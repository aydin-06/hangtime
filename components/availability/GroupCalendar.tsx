"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { FaceStack } from "@/components/availability/FaceStack";
import { FreeBlockSheet } from "@/components/availability/FreeBlockSheet";
import { PlanBlock } from "@/components/availability/PlanBlock";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { Button } from "@/components/ui/button";
import { buildSlots, computeSlotAvailability } from "@/lib/availability";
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
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [picked, setPicked] = useState<FreeBlock | null>(null);
  const people = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const ids = useMemo(() => (selected.length > 0 ? selected : members.map((m) => m.id)), [selected, members]);
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, d) => addDaysKey(weekStart, d)), [weekStart]);

  // Plans drawn on the calendar (all of them for now; filters come with the controls). A visible plan
  // hides the free time under it.
  const visiblePlans = plans;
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

  const nameOf = (id: string) => people.get(id)?.name ?? "";

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const columns = "grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] gap-[3px] lg:grid-cols-[2.75rem_repeat(7,minmax(0,1fr))]";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button asChild variant="outline" size="icon" aria-label="Previous week">
          <Link href={prevHref} scroll={false}>
            <ChevronLeft />
          </Link>
        </Button>
        <div className="text-center">
          <p className="text-base font-semibold">{fmtWeekRange(weekStart)}</p>
          <Link href={thisWeekHref} scroll={false} className="text-sm text-cypress underline-offset-4 hover:underline">
            This week
          </Link>
        </div>
        <Button asChild variant="outline" size="icon" aria-label="Next week">
          <Link href={nextHref} scroll={false}>
            <ChevronRight />
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Limit the calendar to these people">
        {members.map((m) => {
          const on = selected.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(m.id)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full border pl-1.5 pr-4 text-sm font-medium transition-colors duration-150",
                on ? "border-cypress bg-cypress text-white" : "border-line bg-surface text-ink hover:bg-sand",
              )}
            >
              <MemberAvatar name={m.name} color={m.color} size={28} />
              {m.name}
            </button>
          );
        })}
      </div>

      {/* --pph is pixels per hour: 32 on phones, 40 from 1024 px wide. Everything is positioned from it. */}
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
              {blocks
                .filter((b) => b.dateKey === dateKey)
                .map((b) => {
                  const free = b.freeIds.length;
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
                        background: HEAT_STEPS[step],
                        color: step === 4 ? "#FFFFFF" : "#1E2A26",
                        outline: isPicked ? "3px solid #1E2A26" : "none",
                        outlineOffset: 1,
                      }}
                    >
                      {onDesktop.faces && (
                        <span className="max-lg:hidden">
                          <FaceStack ids={faces} people={people} compact={false} />
                        </span>
                      )}
                      {onDesktop.label && (
                        <span aria-hidden className="mt-1 text-[0.6875rem] font-semibold leading-tight max-lg:hidden">
                          {freeLabel(free, ids.length)}
                        </span>
                      )}
                      {onPhone.faces && (
                        <span className="lg:hidden">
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

      {blocks.length === 0 && pieces.length === 0 && (
        <p className="text-center text-sm text-muted-foreground">Nobody has shared free time this week.</p>
      )}

      <FreeBlockSheet block={picked} total={ids.length} people={people} now={now} onClose={() => setPicked(null)} />
    </div>
  );
}
