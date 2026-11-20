"use client";

import { useEffect, useRef } from "react";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { PlanBlock } from "@/components/availability/PlanBlock";
import { DAY_HOURS, HOURS, type CalendarViewData } from "@/components/availability/CalendarWeekView";
import { isFaded } from "@/lib/calendar-prefs";
import { HEAT_STEPS, heatStep } from "@/lib/colors";
import { SCALE, TILE_GAP, blockRange, orderFaces } from "@/lib/group-blocks";
import { DAY_NAMES, DAY_NAMES_LONG, GRID_START_MIN, fmtDateKey, ptMinutes, ptToDate } from "@/lib/time";
import { cn } from "@/lib/utils";

const FACE = 30; // avatar size in the day view
const FULL_TILE = 60; // below this height a tile shows the first line and one row of faces beside it
const ROW_FITS = 36; // the least height that has room for a 30 px face next to the first line

/** The seven day buttons under the controls: day name over date. The selected day is filled deep sea with sunshine text; today's date is a coral square. */
function DayStrip({
  days,
  day,
  todayKey,
  onSelect,
}: {
  days: string[];
  day: string;
  todayKey: string;
  onSelect: (dateKey: string) => void;
}) {
  return (
    <div role="group" aria-label="Pick a day" className="grid grid-cols-7 gap-1 lg:max-w-[720px]">
      {days.map((k, i) => {
        const on = k === day;
        return (
          <button
            key={k}
            type="button"
            aria-pressed={on}
            aria-label={`${DAY_NAMES_LONG[i]} ${fmtDateKey(k, "MMMM d")}`}
            onClick={() => onSelect(k)}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center rounded-xl border-2 border-ink text-center font-semibold leading-tight transition-colors duration-150",
              on ? "bg-ink text-sun" : "bg-surface text-ink hover:bg-sand",
            )}
          >
            <span className="text-[0.6875rem] font-bold uppercase tracking-wide">{DAY_NAMES[i]}</span>
            <span className={cn("font-display text-base font-bold", k === todayKey && !on && "rounded-md bg-terracotta px-1.5 text-on-coral")}>{k.slice(8).replace(/^0/, "")}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * One day in a single wide column: 48 px per hour, every free person's face on the tile, and full
 * plan details. It uses the same data, filters, slider and cascade rules as the week view.
 */
export function CalendarDayView({
  data,
  days,
  day,
  todayKey,
  onSelectDay,
}: {
  data: CalendarViewData;
  days: string[];
  day: string;
  todayKey: string;
  onSelectDay: (dateKey: string) => void;
}) {
  const { blocks, showFree, pieces, planById, people, total, minFree, meId, now, picked, onPick } = data;
  const column = useRef<HTMLDivElement>(null);
  const nameOf = (id: string) => people.get(id)?.name ?? "";
  const dayIndex = Math.max(0, days.indexOf(day));

  // On phones, opening today scrolls so the current time is near the top.
  useEffect(() => {
    if (day !== todayKey || window.matchMedia("(min-width: 1024px)").matches) return;
    const el = column.current;
    if (!el) return;
    const nowMin = Math.max(GRID_START_MIN, ptMinutes(new Date()));
    const top = el.getBoundingClientRect().top + window.scrollY + ((nowMin - GRID_START_MIN) / 60) * SCALE.day - 120;
    window.scrollTo({ top: Math.max(0, top) });
  }, [day, todayKey]);

  const dayBlocks = (showFree ? blocks : []).filter((b) => b.dateKey === day);
  const dayPieces = pieces.filter((p) => p.dateKey === day);

  return (
    <div className="space-y-3">
      <DayStrip days={days} day={day} todayKey={todayKey} onSelect={onSelectDay} />

      <div className="[--cascade:26%] [--pph:48px] lg:max-w-[720px]">
        <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-[3px]">
          <div aria-hidden className="relative" style={{ height: `calc(var(--pph) * ${DAY_HOURS})` }}>
            {HOURS.map((h, i) => (
              <span
                key={h}
                className={cn("absolute right-1.5 text-[0.6875rem] leading-none text-muted-foreground", i !== 0 && "-translate-y-1/2")}
                style={{ top: `calc(var(--pph) * ${i})` }}
              >
                {h % 12 === 0 ? 12 : h % 12} {h < 12 ? "AM" : "PM"}
              </span>
            ))}
          </div>

          <div ref={column} className="relative box-content rounded-lg border-[1.5px] border-line bg-surface" style={{ height: `calc(var(--pph) * ${DAY_HOURS})` }}>
            {dayBlocks.map((b) => {
              const free = b.freeIds.length;
              const faded = isFaded(free, minFree);
              const step = heatStep(free, total);
              const dur = (b.endMin - b.startMin) / 60;
              const heightPx = dur * SCALE.day - TILE_GAP;
              const full = heightPx >= FULL_TILE;
              const over = ptToDate(b.dateKey, b.endMin) <= now;
              const isPicked = picked?.dateKey === b.dateKey && picked.startMin === b.startMin;
              const label = `${DAY_NAMES_LONG[dayIndex]} ${blockRange(b)}, ${free} of ${total} free`;
              const faces = orderFaces(b.freeIds, meId, nameOf);
              return (
                <button
                  key={`${b.dateKey}-${b.startMin}`}
                  type="button"
                  aria-label={label}
                  title={label}
                  onClick={() => onPick(b)}
                  className={cn(
                    "absolute inset-x-0 flex flex-col items-start justify-center gap-0.5 overflow-hidden rounded-[9px] px-2 py-[7px] text-left outline-hidden transition-[filter] duration-150 hover:brightness-95 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cypress",
                  )}
                  style={{
                    top: `calc(var(--pph) * ${(b.startMin - GRID_START_MIN) / 60})`,
                    height: `calc(var(--pph) * ${dur} - ${TILE_GAP}px)`,
                    background: faded ? "#F6ECD2" : over ? `color-mix(in srgb, ${HEAT_STEPS[step]} 45%, var(--surface))` : HEAT_STEPS[step],
                    color: faded ? "var(--muted-foreground)" : step === 4 && !over ? "#FFFFFF" : "var(--ink)",
                    outline: isPicked ? "3px solid var(--ink)" : "none",
                    outlineOffset: 1,
                  }}
                >
                  {full ? (
                    <>
                      <span aria-hidden className="text-[15px] font-semibold leading-5">
                        {free} of {total} free
                      </span>
                      <span aria-hidden className="text-[13px] leading-4">
                        {blockRange(b)}
                      </span>
                      <span aria-hidden className={cn("mt-1 flex flex-wrap gap-1", faded && "opacity-45")}>
                        {faces.map((id) => {
                          const m = people.get(id);
                          return m ? <MemberAvatar key={id} name={m.name} color={m.color} size={FACE} ring src={m.avatarUrl} /> : null;
                        })}
                      </span>
                    </>
                  ) : (
                    // A short tile: the first line and one row of faces beside it. Faces that don't fit wrap
                    // out of a one-row-high box and are hidden, so none is ever cut in half.
                    <span aria-hidden className="flex w-full items-center gap-2">
                      <span className="shrink-0 text-[15px] font-semibold leading-5">
                        {free} of {total} free
                      </span>
                      {heightPx >= ROW_FITS && (
                        <span className={cn("flex h-[30px] min-w-0 flex-1 flex-wrap content-start justify-end gap-1 overflow-hidden", faded && "opacity-45")}>
                          {faces.map((id) => {
                            const m = people.get(id);
                            return m ? <MemberAvatar key={id} name={m.name} color={m.color} size={FACE} ring src={m.avatarUrl} /> : null;
                          })}
                        </span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}

            {dayPieces.map((pc) => {
              const plan = planById.get(pc.id);
              return plan ? (
                <PlanBlock key={`${pc.id}-${pc.dateKey}`} plan={plan} piece={pc} dayName={DAY_NAMES_LONG[dayIndex]} now={now} mode="day" />
              ) : null;
            })}

            {dayBlocks.length === 0 && dayPieces.length === 0 && (
              <p className="absolute inset-x-0 top-6 px-4 text-center text-sm text-muted-foreground">
                {showFree ? "Nobody is free and nothing is planned for this day." : "Nothing is planned for this day."}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
