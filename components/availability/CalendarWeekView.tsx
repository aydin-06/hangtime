"use client";

import Link from "next/link";
import { FaceStack } from "@/components/availability/FaceStack";
import { PlanBlock } from "@/components/availability/PlanBlock";
import { isFaded } from "@/lib/calendar-prefs";
import { HEAT_STEPS, heatStep } from "@/lib/colors";
import {
  SCALE,
  TILE_GAP,
  blockRange,
  freeLabel,
  orderFaces,
  tileContent,
  type FreeBlock,
  type PlanPiece,
} from "@/lib/group-blocks";
import { DAY_NAMES, DAY_NAMES_LONG, GRID_END_MIN, GRID_START_MIN, fmtDateKey, ptToDate } from "@/lib/time";
import type { CalendarPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

export type CalendarPerson = { id: string; name: string; color: string; avatarUrl?: string | null };

/** Everything both views draw: the merged free blocks, the visible plans' pieces, and who is included. */
export type CalendarViewData = {
  blocks: FreeBlock[];
  showFree: boolean;
  pieces: PlanPiece[];
  planById: Map<string, CalendarPlan>;
  people: Map<string, CalendarPerson>;
  total: number; // how many people are included
  minFree: number; // the slider's value
  meId: string;
  now: Date;
  picked: FreeBlock | null;
  onPick: (b: FreeBlock) => void;
};

export const HOURS = Array.from({ length: (GRID_END_MIN - GRID_START_MIN) / 60 }, (_, i) => GRID_START_MIN / 60 + i); // 8..23
export const DAY_HOURS = (GRID_END_MIN - GRID_START_MIN) / 60; // 16

/** "4 PM" on desktop, "4p" on phones. */
function hourText(h: number, compact: boolean) {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return compact ? `${h12}${h < 12 ? "a" : "p"}` : `${h12} ${h < 12 ? "AM" : "PM"}`;
}

/** The day's number. Today's is a coral rounded square with deep-sea text and outline. */
function DayNumber({ dateKey, todayKey }: { dateKey: string; todayKey: string }) {
  const today = dateKey === todayKey;
  return (
    <span
      className={cn(
        "mt-0.5 flex h-6 min-w-[26px] items-center justify-center font-display text-[0.8125rem] font-semibold lg:text-[0.9375rem]",
        today ? "rounded-lg border-2 border-ink bg-terracotta px-1 text-on-coral" : "text-ink",
      )}
    >
      {dateKey.slice(8).replace(/^0/, "")}
    </span>
  );
}

/** The week: seven day columns of merged free tiles and plans. Positioned from --pph and --cascade. */
export function CalendarWeekView({
  data,
  days,
  todayKey,
  dayHrefPrefix,
  onOpenDay,
  plainHeaders = false,
  emptyState,
}: {
  data: CalendarViewData;
  days: string[];
  todayKey: string;
  dayHrefPrefix: string;
  onOpenDay: (dateKey: string) => void;
  /** Day headers are plain text (no link to a day view). */
  plainHeaders?: boolean;
  /** A centred line over the empty columns, with an optional link beneath it. */
  emptyState?: { message: string; href: string; label: string };
}) {
  const { blocks, showFree, pieces, planById, people, total, minFree, meId, now, picked, onPick } = data;
  const nameOf = (id: string) => people.get(id)?.name ?? "";
  const columns = "grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] gap-[3px] lg:grid-cols-[2.75rem_repeat(7,minmax(0,1fr))]";

  return (
    // --pph is pixels per hour: 32 on phones, 40 from 1024 px wide. Everything is positioned from it.
    <div className="[--cascade:22%] [--pph:32px] lg:[--cascade:26%] lg:[--pph:40px]">
      <div className={cn(columns, "pb-1.5 text-center text-xs font-semibold text-muted-foreground")}>
        <span aria-hidden />
        {days.map((k, i) =>
          plainHeaders ? (
            <span key={k} className="flex min-h-9 flex-col items-center justify-center px-0.5 leading-[1.1]">
              <span className="text-[0.625rem] font-bold text-muted-foreground lg:text-xs">{DAY_NAMES[i]}</span>
              <DayNumber dateKey={k} todayKey={todayKey} />
            </span>
          ) : (
          <Link
            key={k}
            href={`${dayHrefPrefix}${k}`}
            scroll={false}
            onClick={(e) => {
              // A plain click switches in place; a modified click (new tab) follows the link.
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onOpenDay(k);
            }}
            aria-label={`Open ${DAY_NAMES_LONG[i]} ${fmtDateKey(k, "MMMM d")} in the day view`}
            className="flex min-h-9 flex-col items-center justify-center rounded-lg px-0.5 leading-[1.1] no-underline transition-colors duration-150 hover:bg-sand"
          >
            <span className="text-[0.625rem] font-bold text-muted-foreground lg:text-xs">{DAY_NAMES[i]}</span>
            <DayNumber dateKey={k} todayKey={todayKey} />
          </Link>
          ),
        )}
      </div>

      <div className={cn(columns, "relative")}>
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
          <div key={dateKey} className="relative box-content rounded-lg border-[1.5px] border-line bg-surface" style={{ height: `calc(var(--pph) * ${DAY_HOURS})` }}>
            {(showFree ? blocks : [])
              .filter((b) => b.dateKey === dateKey)
              .map((b) => {
                const free = b.freeIds.length;
                const faded = isFaded(free, minFree);
                const step = heatStep(free, total);
                const dur = (b.endMin - b.startMin) / 60;
                const over = ptToDate(b.dateKey, b.endMin) <= now;
                const isPicked = picked?.dateKey === b.dateKey && picked.startMin === b.startMin;
                const onDesktop = tileContent(dur * SCALE.desktop - TILE_GAP, false);
                const onPhone = tileContent(dur * SCALE.phone - TILE_GAP, true);
                const faces = orderFaces(b.freeIds, meId, nameOf);
                const label = `${DAY_NAMES_LONG[dayIndex]} ${blockRange(b)}, ${free} of ${total} free`;
                return (
                  <button
                    key={`${b.dateKey}-${b.startMin}`}
                    type="button"
                    aria-label={label}
                    title={label}
                    onClick={() => onPick(b)}
                    className={cn(
                      "absolute inset-x-0 flex flex-col items-start overflow-hidden rounded-[7px] p-[3px] text-left outline-hidden transition-[filter] duration-150 hover:brightness-95 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cypress lg:rounded-[9px] lg:p-1",
                    )}
                    style={{
                      top: `calc(var(--pph) * ${(b.startMin - GRID_START_MIN) / 60})`,
                      height: `calc(var(--pph) * ${dur} - ${TILE_GAP}px)`,
                      // Below the slider's number: quiet but still there, with its faces and label faded.
                      background: faded ? "#F6ECD2" : over ? `color-mix(in srgb, ${HEAT_STEPS[step]} 45%, var(--surface))` : HEAT_STEPS[step],
                      color: faded ? "var(--muted-foreground)" : step === 4 && !over ? "#FFFFFF" : "var(--ink)",
                      outline: isPicked ? "3px solid var(--ink)" : "none",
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
                        {freeLabel(free, total)}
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
        {emptyState && (
          <div className="pointer-events-none absolute inset-x-0 top-1/3 flex flex-col items-center gap-1 px-6 text-center">
            <p className="text-sm font-medium text-muted-foreground">{emptyState.message}</p>
            <Link href={emptyState.href} className="pointer-events-auto inline-flex min-h-11 items-center text-sm font-semibold text-cypress underline-offset-4 hover:underline">
              {emptyState.label}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
