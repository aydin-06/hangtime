"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import {
  buildSlots,
  computeSlotAvailability,
  type SlotAvailability,
} from "@/lib/availability";
import {
  deserializeAvailability,
  type SerializedAvailability,
} from "@/lib/availability-serial";
import { HEAT_STEPS, heatStep } from "@/lib/colors";
import {
  DAY_NAMES,
  DAY_NAMES_LONG,
  GRID_ROWS,
  addDaysKey,
  fmtDateKey,
  fmtWeekRange,
  minutesLabel,
  ptToDate,
  toTimeInput,
} from "@/lib/time";
import { cn } from "@/lib/utils";

type MemberLite = { id: string; name: string; color: string };

export function Heatmap({
  data,
  members,
  weekStart,
  todayKey,
  nowIso,
  prevHref,
  nextHref,
  thisWeekHref,
}: {
  data: SerializedAvailability;
  members: MemberLite[];
  weekStart: string; // Monday, yyyy-MM-dd
  todayKey: string;
  nowIso: string;
  prevHref: string;
  nextHref: string;
  thisWeekHref: string;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [cell, setCell] = useState<SlotAvailability | null>(null);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const ids = useMemo(
    () => (selected.length > 0 ? selected : members.map((m) => m.id)),
    [selected, members],
  );
  const now = useMemo(() => new Date(nowIso), [nowIso]);

  const slots = useMemo(
    () =>
      computeSlotAvailability(
        buildSlots(ptToDate(weekStart, 0), ptToDate(addDaysKey(weekStart, 7), 0), {
          includePast: true,
          now,
        }),
        deserializeAvailability(data),
        ids,
      ),
    [data, weekStart, ids, now],
  );

  const days = Array.from({ length: 7 }, (_, d) => addDaysKey(weekStart, d));
  const rangeLabel = fmtWeekRange(weekStart);

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const planHref = (s: SlotAvailability) => {
    const end = new Date(s.slot.start.getTime() + 60 * 60_000);
    const endTime = end > ptToDate(s.slot.dateKey, 1440) ? "23:59" : toTimeInput(end);
    return `/plans/new?date=${s.slot.dateKey}&start=${toTimeInput(s.slot.start)}&end=${endTime}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button asChild variant="outline" size="icon" aria-label="Previous week">
          <Link href={prevHref} scroll={false}>
            <ChevronLeft />
          </Link>
        </Button>
        <div className="text-center">
          <p className="text-base font-semibold">{rangeLabel}</p>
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

      <div className="flex flex-wrap gap-2" role="group" aria-label="Limit the heatmap to these people">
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

      <div className="pr-1">
        <div
          className="grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] gap-[3px] pb-1.5 text-center text-xs font-semibold text-muted-foreground"
          aria-hidden
        >
          <span />
          {days.map((k, i) => (
            <span key={k} className={cn(k === todayKey && "text-terracotta-deep")}>
              {DAY_NAMES[i].charAt(0)}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-0">
          <div
            aria-hidden
            className="grid gap-y-[3px]"
            style={{ gridTemplateRows: `repeat(${GRID_ROWS}, 22px)` }}
          >
            {Array.from({ length: GRID_ROWS }, (_, r) => {
              const m = 480 + r * 30;
              const hour = m / 60;
              const show = m % 60 === 0 && hour % 2 === 0;
              return (
                <span key={r} className="pr-1.5 text-right text-[0.6875rem] leading-[22px] text-muted-foreground">
                  {show ? `${hour % 12 === 0 ? 12 : hour % 12}${hour < 12 ? "a" : "p"}` : ""}
                </span>
              );
            })}
          </div>
          <div
            role="grid"
            aria-label="Group availability for the week. Each cell shows how many people are free."
            className="grid grid-cols-7 gap-[3px]"
            style={{ gridTemplateRows: `repeat(${GRID_ROWS}, 22px)`, gridAutoFlow: "row" }}
          >
            {Array.from({ length: GRID_ROWS }, (_, row) =>
              Array.from({ length: 7 }, (_, day) => {
                const s = slots[day * GRID_ROWS + row];
                const free = s.freeIds.length;
                const step = heatStep(free, ids.length);
                const past = s.slot.end <= now;
                const picked = cell?.slot.start.getTime() === s.slot.start.getTime();
                const label = `${DAY_NAMES_LONG[day]} ${minutesLabel(s.slot.startMin)}: ${free} of ${ids.length} free`;
                return (
                  <button
                    key={`${day}-${row}`}
                    type="button"
                    role="gridcell"
                    aria-label={label}
                    title={label}
                    onClick={() => setCell(s)}
                    className={cn(
                      "flex items-center justify-center rounded-[6px] text-[0.6875rem] font-semibold outline-none transition-[filter,outline-offset] duration-150 hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ink",
                      step === 0 && "border border-line",
                      past && "opacity-55",
                    )}
                    style={{
                      background: HEAT_STEPS[step],
                      color: step >= 3 ? "#FFFFFF" : "#1E2A26",
                      outline: picked ? "2px solid #C2552D" : "none",
                      outlineOffset: 1,
                    }}
                  >
                    {free > 0 ? free : ""}
                  </button>
                );
              }),
            )}
          </div>
        </div>
      </div>

      <Legend />

      <Sheet open={!!cell} onOpenChange={(o) => !o && setCell(null)}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-3xl border-line bg-surface lg:inset-y-0 lg:right-0 lg:left-auto lg:h-full lg:max-h-none lg:w-[26rem] lg:max-w-md lg:rounded-none lg:border-l"
        >
          {cell && (
            <>
              <SheetHeader>
                <SheetTitle className="text-2xl">
                  {fmtDateKey(cell.slot.dateKey, "EEE")} {minutesLabel(cell.slot.startMin)} · {cell.freeIds.length} of {ids.length} free
                </SheetTitle>
                <SheetDescription>{fmtDateKey(cell.slot.dateKey, "EEEE, MMMM d")}</SheetDescription>
              </SheetHeader>
              <div className="space-y-5 px-4 pb-6">
                <PeopleList
                  title={`Free (${cell.freeIds.length})`}
                  empty="Nobody is free in this slot."
                  rows={cell.freeIds.map((id) => ({ id, note: null }))}
                  memberById={memberById}
                />
                <PeopleList
                  title={`Busy (${cell.busy.length})`}
                  empty="Nobody is busy."
                  rows={cell.busy.map((b) => ({
                    id: b.userId,
                    note: b.label ?? (b.reason === "plan" ? "A plan" : null),
                  }))}
                  memberById={memberById}
                />
                <Button asChild className="w-full" size="lg">
                  <Link href={planHref(cell)}>Plan something here</Link>
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function PeopleList({
  title,
  empty,
  rows,
  memberById,
}: {
  title: string;
  empty: string;
  rows: { id: string; note: string | null }[];
  memberById: Map<string, MemberLite>;
}) {
  return (
    <section>
      <h3 className="mb-2 font-sans text-sm font-semibold text-muted-foreground">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const m = memberById.get(r.id);
            if (!m) return null;
            return (
              <li key={r.id} className="flex items-center gap-3">
                <MemberAvatar name={m.name} color={m.color} size={32} />
                <span className="font-medium">{m.name}</span>
                {r.note && <span className="truncate text-sm text-muted-foreground">· {r.note}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Legend() {
  return (
    <div className="flex items-center justify-between text-xs text-muted-foreground" aria-hidden>
      <span>Nobody free</span>
      <span className="flex gap-[3px]">
        {HEAT_STEPS.map((c, i) => (
          <span
            key={c}
            className={cn("h-3 w-7 rounded-[4px]", i === 0 && "border border-line")}
            style={{ background: c }}
          />
        ))}
      </span>
      <span>Everyone free</span>
    </div>
  );
}
