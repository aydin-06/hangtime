"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { saveManualDay } from "@/lib/actions/availability";
import { cellsBetween, rowToMin, type Block } from "@/lib/blocks";
import {
  MAX_OVERNIGHT_END,
  cellInfo,
  dragMode,
  eraseCell,
  mergeManual,
  mergeSkips,
  paintCell,
  skipAllWeekly,
  toDayPayload,
  type CellInfo,
  type DayModel,
  type ImportedInterval,
  type WeekDayData,
} from "@/lib/manual-week";
import {
  DAY_NAMES,
  DAY_NAMES_LONG,
  GRID_ROWS,
  fmtDateKey,
  fmtWeekRange,
  minutesLabel,
  ptMinutes,
} from "@/lib/time";
import { cn } from "@/lib/utils";

type Rect = { left: number; top: number; width: number; height: number };
type Cell = { day: number; row: number };
type Drag = { mode: "paint" | "erase"; start: Cell; last: Cell; moved: boolean; days: Set<number> };
type Editor =
  | { type: "manual"; day: number; orig: { start: number; end: number }; rect: Rect }
  | { type: "weekly"; day: number; block: Block; rect: Rect }
  | { type: "imported"; day: number; item: ImportedInterval; rect: Rect };

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
const parseTime = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return h * 60 + m;
};
const rectOf = (el: Element | null): Rect | null => {
  const r = el?.getBoundingClientRect();
  return r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
};

/** "2a", "10:30p": a compact time for the early-morning marker. */
function shortTime(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mm ? `:${pad(mm)}` : ""}${h < 12 ? "a" : "p"}`;
}

/**
 * Turns two time inputs into minutes after the start day's midnight. An end that is
 * not after the start means the next morning (10 PM to 2 AM), up to 8 AM.
 */
function resolveRange(startV: string, endV: string): { start: number; end: number } | { error: string } {
  if (!startV || !endV) return { error: "Pick a start and an end time." };
  const start = parseTime(startV);
  const e = parseTime(endV);
  if (start > 1410) return { error: "Start by 11:30 PM. For later, add it on the next day." };
  if (e === start) return { error: "The start and end can't be the same." };
  const end = e < start ? 1440 + e : e;
  if (end > MAX_OVERNIGHT_END) {
    return { error: "Overnight events can run until 8 AM at most. For longer, add another event the next day." };
  }
  return { start, end };
}

function describeEnd(end: number): string {
  return end > 1440 ? `${minutesLabel(end)} the next day` : minutesLabel(end);
}

export function ManualWeekGrid({
  weekStart,
  weekly,
  days,
  todayKey,
  nowIso,
  prevHref,
  nextHref,
  thisWeekHref,
  weeklyModeHref,
}: {
  weekStart: string;
  weekly: Block[];
  days: WeekDayData[];
  todayKey: string;
  nowIso: string;
  prevHref: string | null;
  nextHref: string;
  thisWeekHref: string;
  weeklyModeHref: string;
}) {
  const weeklyByDay = useMemo(
    () => Array.from({ length: 7 }, (_, d) => weekly.filter((b) => b.day === d)),
    [weekly],
  );
  const [models, setModels] = useState<DayModel[]>(() => days.map((d) => ({ manual: d.manual, skips: d.skips })));
  const modelsRef = useRef(models);
  const savedRef = useRef(models);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const gridRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const [focus, setFocus] = useState<Cell>({ day: 0, row: 0 });
  const [editor, setEditor] = useState<Editor | null>(null);
  const [dayMenu, setDayMenu] = useState<{ day: number; rect: Rect } | null>(null);
  const [label, setLabel] = useState("");
  const [startT, setStartT] = useState("09:00");
  const [endT, setEndT] = useState("10:00");
  const [formError, setFormError] = useState<string | null>(null);

  const nowMin = useMemo(() => ptMinutes(new Date(nowIso)), [nowIso]);
  const isCurrentWeek = prevHref === null;

  const infos = useMemo(
    () =>
      models.map((m, d) =>
        Array.from({ length: GRID_ROWS }, (_, r) => cellInfo(m, days[d].imported, weeklyByDay[d], r)),
      ),
    [models, days, weeklyByDay],
  );

  const disabled = useCallback(
    (day: number, row: number) =>
      days[day].dateKey < todayKey || (days[day].dateKey === todayKey && rowToMin(row) + 30 <= nowMin),
    [days, todayKey, nowMin],
  );

  const update = useCallback((day: number, fn: (d: DayModel) => DayModel) => {
    modelsRef.current = modelsRef.current.map((m, i) => (i === day ? fn(m) : m));
    setModels(modelsRef.current);
  }, []);

  /** Save the given days in order. A failed day rolls back to what was last saved. */
  const commit = useCallback(
    (dayIdx: number[]) => {
      chain.current = chain.current.then(async () => {
        for (const d of dayIdx) {
          const model = modelsRef.current[d];
          const res = await saveManualDay({ day: days[d].dateKey, ...toDayPayload(model) });
          if (res.ok) {
            savedRef.current = savedRef.current.map((m, i) => (i === d ? model : m));
          } else {
            toast.error(`Couldn't save: ${res.error}`);
            update(d, () => savedRef.current[d]);
          }
        }
      });
    },
    [days, update],
  );

  const infoNow = (c: Cell): CellInfo =>
    cellInfo(modelsRef.current[c.day], days[c.day].imported, weeklyByDay[c.day], c.row);

  function cellFromPoint(x: number, y: number): Cell | null {
    const el = gridRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const px = x - r.left;
    const py = y - r.top;
    if (px < 0 || py < 0 || px >= r.width || py >= r.height) return null;
    return {
      day: Math.min(6, Math.floor(px / (r.width / 7))),
      row: Math.min(GRID_ROWS - 1, Math.floor(py / (r.height / GRID_ROWS))),
    };
  }

  function apply(mode: "paint" | "erase", c: Cell) {
    if (disabled(c.day, c.row)) return;
    update(c.day, (d) => {
      const info = cellInfo(d, days[c.day].imported, weeklyByDay[c.day], c.row);
      return mode === "paint" ? paintCell(d, info) : eraseCell(d, info);
    });
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const c = cellFromPoint(e.clientX, e.clientY);
    if (!c || disabled(c.day, c.row)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const mode = dragMode(infoNow(c).kind);
    setFocus(c);
    drag.current = {
      mode: mode === "none" ? "erase" : mode,
      start: c,
      last: c,
      moved: false,
      days: new Set([c.day]),
    };
    // Painting starts at once. Erasing waits: a tap on a busy block opens its editor.
    if (mode === "paint") apply("paint", c);
    if (mode === "none") drag.current.mode = "erase"; // read-only: only a tap matters
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const c = cellFromPoint(e.clientX, e.clientY);
    if (!c || (c.day === d.last.day && c.row === d.last.row)) return;
    const startKind = infoNow(d.start).kind;
    if (startKind === "imported") return; // imported events can't be dragged over
    if (!d.moved) {
      d.moved = true;
      if (d.mode === "erase") apply("erase", d.start);
    }
    for (const step of cellsBetween(d.last, c)) {
      apply(d.mode, step);
      d.days.add(step.day);
    }
    d.last = c;
  }

  function finish(cancelled: boolean) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (cancelled) {
      for (const day of d.days) update(day, () => savedRef.current[day]);
      return;
    }
    const kind = infoNow(d.start).kind;
    if (!d.moved && (kind === "manual" || kind === "weekly" || kind === "imported")) {
      openEditor(d.start);
      return;
    }
    commit([...d.days]);
  }

  function openEditor(c: Cell) {
    const info = infoNow(c);
    const rect = rectOf(document.getElementById(`mw-${c.day}-${c.row}`));
    if (!rect) return;
    setFormError(null);
    if (info.kind === "manual" && info.manual) {
      setLabel(info.manual.label ?? "");
      setStartT(hhmm(info.manual.start));
      setEndT(hhmm(info.manual.end));
      setEditor({ type: "manual", day: c.day, orig: { start: info.manual.start, end: info.manual.end }, rect });
    } else if (info.kind === "weekly" && info.weekly) {
      setEditor({ type: "weekly", day: c.day, block: info.weekly, rect });
    } else if (info.kind === "imported" && info.imported) {
      setEditor({ type: "imported", day: c.day, item: info.imported, rect });
    }
  }

  function onKeyDown(e: React.KeyboardEvent, c: Cell) {
    const move = (dd: number, dr: number) => {
      e.preventDefault();
      const next = {
        day: Math.max(0, Math.min(6, c.day + dd)),
        row: Math.max(0, Math.min(GRID_ROWS - 1, c.row + dr)),
      };
      setFocus(next);
      document.getElementById(`mw-${next.day}-${next.row}`)?.focus();
    };
    if (e.key === "ArrowLeft") move(-1, 0);
    else if (e.key === "ArrowRight") move(1, 0);
    else if (e.key === "ArrowUp") move(0, -1);
    else if (e.key === "ArrowDown") move(0, 1);
    else if (e.key === " ") {
      e.preventDefault();
      if (disabled(c.day, c.row)) return;
      const mode = dragMode(infoNow(c).kind);
      if (mode === "none") return;
      apply(mode, c);
      commit([c.day]);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!disabled(c.day, c.row)) openEditor(c);
    }
  }

  // ----- editor actions -----

  function saveManualEdit() {
    if (editor?.type !== "manual") return;
    const r = resolveRange(startT, endT);
    if ("error" in r) return setFormError(r.error);
    const { day, orig } = editor;
    update(day, (d) => ({
      ...d,
      manual: mergeManual([
        ...d.manual.filter((i) => !(i.start === orig.start && i.end === orig.end)),
        { start: r.start, end: r.end, label: label.trim() ? label.trim().slice(0, 40) : null },
      ]),
    }));
    commit([day]);
    setEditor(null);
  }

  function deleteManual() {
    if (editor?.type !== "manual") return;
    const { day, orig } = editor;
    update(day, (d) => ({ ...d, manual: d.manual.filter((i) => !(i.start === orig.start && i.end === orig.end)) }));
    commit([day]);
    setEditor(null);
  }

  function freeWeeklyBlock() {
    if (editor?.type !== "weekly") return;
    const { day, block } = editor;
    update(day, (d) => ({ ...d, skips: mergeSkips([...d.skips, { start: block.start, end: block.end }]) }));
    commit([day]);
    setEditor(null);
  }

  function openDayMenu(day: number) {
    const rect = rectOf(document.getElementById(`mw-h-${day}`));
    if (!rect) return;
    setLabel("");
    setStartT("09:00");
    setEndT("10:00");
    setFormError(null);
    setDayMenu({ day, rect });
  }

  function dayAllDay() {
    if (!dayMenu) return;
    const { day } = dayMenu;
    update(day, (d) => ({ ...d, manual: mergeManual([...d.manual, { start: 480, end: 1440, label: label.trim() || null }]) }));
    commit([day]);
    setDayMenu(null);
  }

  function dayFree() {
    if (!dayMenu) return;
    const { day } = dayMenu;
    update(day, (d) => ({ manual: [], skips: mergeSkips([...d.skips, ...skipAllWeekly(weeklyByDay[day])]) }));
    commit([day]);
    setDayMenu(null);
  }

  function dayAddTime(e: React.FormEvent) {
    e.preventDefault();
    if (!dayMenu) return;
    const r = resolveRange(startT, endT);
    if ("error" in r) return setFormError(r.error);
    const { day } = dayMenu;
    update(day, (d) => ({
      ...d,
      manual: mergeManual([...d.manual, { start: r.start, end: r.end, label: label.trim() ? label.trim().slice(0, 40) : null }]),
    }));
    commit([day]);
    setDayMenu(null);
  }

  const anyTail = days.some((d) => d.tailEnd != null);
  const dayMenuDisabled = dayMenu ? days[dayMenu.day].dateKey < todayKey : false;
  const range = resolveRange(startT, endT);

  const kindLabel: Record<string, string> = {
    manual: "busy (this date)",
    weekly: "busy (repeats weekly)",
    imported: "busy (from a calendar)",
    skipped: "free this week",
    free: "free",
  };

  return (
    <div className="space-y-3">
      {/* Week navigation */}
      <div className="flex items-center justify-between gap-2">
        {prevHref ? (
          <Button asChild variant="outline" size="icon" aria-label="Previous week">
            <Link href={prevHref} replace scroll={false}>
              <ChevronLeft />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="icon" aria-label="Previous week" disabled>
            <ChevronLeft />
          </Button>
        )}
        <div className="text-center">
          <p className="text-base font-semibold">{fmtWeekRange(weekStart)}</p>
          {!isCurrentWeek && (
            <Link href={thisWeekHref} replace scroll={false} className="text-sm text-cypress underline-offset-4 hover:underline">
              This week
            </Link>
          )}
        </div>
        <Button asChild variant="outline" size="icon" aria-label="Next week">
          <Link href={nextHref} replace scroll={false}>
            <ChevronRight />
          </Link>
        </Button>
      </div>

      <p className="text-sm text-muted-foreground">
        Tap or drag to mark busy times on these dates. Start on a busy time and drag to erase it. Erasing a faded weekly
        time frees it for that date only. Tap a date for all-day or exact times, including overnight.
      </p>

      <div className="pr-1">
        {/* Date headers: tap one for all-day / exact times */}
        <div className="grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] gap-[2px] pb-1.5 text-center">
          <span />
          {days.map((d, i) => {
            const isToday = d.dateKey === todayKey;
            const past = d.dateKey < todayKey;
            return (
              <button
                key={d.dateKey}
                id={`mw-h-${i}`}
                type="button"
                onClick={() => openDayMenu(i)}
                aria-label={`${DAY_NAMES_LONG[i]} ${fmtDateKey(d.dateKey, "MMMM d")}: day options`}
                className={cn(
                  "flex min-h-11 flex-col items-center justify-center rounded-lg text-xs font-semibold leading-tight transition-colors duration-150 hover:bg-sand",
                  isToday ? "text-terracotta-deep" : "text-muted-foreground",
                  past && "opacity-50",
                )}
              >
                {DAY_NAMES[i].charAt(0)}
                <span className={cn("text-sm", isToday && "rounded-full bg-terracotta-deep px-1.5 text-white")}>
                  {fmtDateKey(d.dateKey, "d")}
                </span>
              </button>
            );
          })}
        </div>

        {/* Early-morning marker: the tail of an overnight event from the night before */}
        {anyTail && (
          <div className="grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] gap-[2px] pb-1.5">
            <span aria-hidden className="pr-1 text-right text-[0.625rem] leading-5 text-muted-foreground">
              early
            </span>
            {days.map((d, i) =>
              d.tailEnd != null ? (
                <span
                  key={d.dateKey}
                  title={`Busy until ${minutesLabel(d.tailEnd)} in the early hours`}
                  aria-label={`${DAY_NAMES_LONG[i]}: busy until ${minutesLabel(d.tailEnd)} in the early hours`}
                  className="flex h-5 items-center justify-center gap-0.5 rounded-md bg-ink/10 text-[0.625rem] font-semibold"
                >
                  <Moon className="size-3" aria-hidden />
                  {shortTime(d.tailEnd)}
                </span>
              ) : (
                <span key={d.dateKey} />
              ),
            )}
          </div>
        )}

        <div className="grid grid-cols-[2.25rem_minmax(0,1fr)]">
          <div aria-hidden className="grid gap-y-[2px]" style={{ gridTemplateRows: `repeat(${GRID_ROWS}, 24px)` }}>
            {Array.from({ length: GRID_ROWS }, (_, r) => {
              const m = rowToMin(r);
              const hour = m / 60;
              return (
                <span key={r} className="pr-1.5 text-right text-[0.6875rem] leading-6 text-muted-foreground">
                  {m % 60 === 0 && hour % 2 === 0 ? `${hour % 12 === 0 ? 12 : hour % 12}${hour < 12 ? "a" : "p"}` : ""}
                </span>
              );
            })}
          </div>

          <div
            ref={gridRef}
            role="grid"
            aria-label="Your busy times by date. Arrow keys move, space paints or erases, enter edits."
            className="paint-surface grid grid-cols-7 gap-[2px]"
            style={{ gridTemplateRows: `repeat(${GRID_ROWS}, 24px)` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => finish(false)}
            onPointerCancel={() => finish(true)}
          >
            {Array.from({ length: GRID_ROWS }, (_, row) =>
              Array.from({ length: 7 }, (_, day) => {
                const info = infos[day][row];
                const prev = infos[day][row - 1];
                const next = infos[day][row + 1];
                const same = (o?: CellInfo) =>
                  !!o && o.kind === info.kind && o.manual === info.manual && o.imported === info.imported && o.weekly === info.weekly;
                const top = !same(prev);
                const bottom = !same(next);
                const off = disabled(day, row);
                const active = focus.day === day && focus.row === row;
                const title =
                  (info.kind === "manual" && info.manual?.label) ||
                  (info.kind === "imported" && info.imported?.label) ||
                  (info.kind === "weekly" && info.weekly?.label) ||
                  null;
                return (
                  <div
                    key={`${day}-${row}`}
                    id={`mw-${day}-${row}`}
                    role="gridcell"
                    aria-label={`${DAY_NAMES_LONG[day]} ${fmtDateKey(days[day].dateKey, "MMM d")} ${minutesLabel(rowToMin(row))}: ${off ? "past" : kindLabel[info.kind]}${title ? `, ${title}` : ""}`}
                    aria-disabled={off}
                    tabIndex={active ? 0 : -1}
                    onFocus={() => setFocus({ day, row })}
                    onKeyDown={(e) => onKeyDown(e, { day, row })}
                    className={cn(
                      "relative outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ink",
                      "bg-sand",
                      info.kind === "manual" && "bg-terracotta-deep",
                      info.kind === "weekly" && "bg-terracotta/40",
                      info.kind === "imported" && "bg-cypress/25",
                      info.kind === "skipped" && "border border-dashed border-terracotta-deep/60 bg-surface",
                      info.kind !== "free" && info.kind !== "skipped" && top && "rounded-t-md",
                      info.kind !== "free" && info.kind !== "skipped" && bottom && "rounded-b-md",
                      (info.kind === "free" || info.kind === "skipped") && "rounded-[4px]",
                      off && "opacity-40",
                    )}
                    style={
                      info.kind === "imported"
                        ? {
                            backgroundImage:
                              "repeating-linear-gradient(135deg, transparent 0 4px, rgba(12,124,141,.30) 4px 8px)",
                          }
                        : undefined
                    }
                  >
                    {top && title && info.kind !== "skipped" && (
                      <span
                        className={cn(
                          "pointer-events-none absolute inset-x-1 top-0.5 truncate text-[0.625rem] font-semibold leading-tight",
                          info.kind === "manual" ? "text-white" : "text-ink",
                        )}
                      >
                        {title}
                      </span>
                    )}
                    {info.kind === "manual" && info.manual && info.manual.end > 1440 && row === GRID_ROWS - 1 && (
                      <Moon className="pointer-events-none absolute bottom-0.5 right-0.5 size-3 text-white" aria-hidden />
                    )}
                  </div>
                );
              }),
            )}
          </div>
        </div>
      </div>

      <Legend />

      {/* Popover for a tapped block */}
      <Popover open={!!editor} onOpenChange={(o) => !o && setEditor(null)}>
        {editor && <Anchor rect={editor.rect} />}
        <PopoverContent align="center" className="w-80 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4">
          {editor?.type === "manual" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveManualEdit();
              }}
              className="space-y-3"
            >
              <p className="font-semibold">
                {fmtDateKey(days[editor.day].dateKey, "EEEE, MMM d")}
              </p>
              <div className="space-y-2">
                <Label htmlFor="mw-label">Label (optional)</Label>
                <Input id="mw-label" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Party, midterm, flight…" />
              </div>
              <TimeFields startT={startT} endT={endT} setStartT={setStartT} setEndT={setEndT} range={range} />
              {formError && (
                <p role="alert" className="text-sm text-danger">
                  {formError}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm">
                  Save
                </Button>
                <Button type="button" size="sm" variant="outline" className="text-danger" onClick={deleteManual}>
                  Delete
                </Button>
              </div>
            </form>
          )}
          {editor?.type === "weekly" && (
            <div className="space-y-3">
              <div>
                <p className="font-semibold">{editor.block.label ?? "Weekly busy time"}</p>
                <p className="text-sm text-muted-foreground">
                  {minutesLabel(editor.block.start)} to {minutesLabel(editor.block.end)}, every {DAY_NAMES_LONG[editor.block.day]}
                </p>
              </div>
              <Button type="button" size="sm" onClick={freeWeeklyBlock}>
                Free this {fmtDateKey(days[editor.day].dateKey, "EEE")} only
              </Button>
              <p className="text-xs text-muted-foreground">
                To change it for good,{" "}
                <Link href={weeklyModeHref} replace className="font-semibold text-cypress underline-offset-4 hover:underline">
                  use weekly mode
                </Link>
                .
              </p>
            </div>
          )}
          {editor?.type === "imported" && (
            <div className="space-y-1">
              <p className="font-semibold">From {editor.item.calendar}</p>
              <p className="text-sm">{editor.item.label ?? "Busy"}</p>
              <p className="text-sm text-muted-foreground">
                {minutesLabel(editor.item.start)} to {minutesLabel(editor.item.end)}
              </p>
              <p className="pt-1 text-xs text-muted-foreground">
                This comes from your connected calendar, so change it there. It updates here on its own.
              </p>
            </div>
          )}
        </PopoverContent>
      </Popover>

      {/* Popover for a tapped date */}
      <Popover open={!!dayMenu} onOpenChange={(o) => !o && setDayMenu(null)}>
        {dayMenu && <Anchor rect={dayMenu.rect} />}
        <PopoverContent align="center" className="w-80 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4">
          {dayMenu && (
            <div className="space-y-3">
              <p className="font-semibold">{fmtDateKey(days[dayMenu.day].dateKey, "EEEE, MMM d")}</p>
              {dayMenuDisabled ? (
                <p className="text-sm text-muted-foreground">Past days can&apos;t be changed.</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={dayAllDay}>
                      Busy all day
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={dayFree}>
                      Free up this day
                    </Button>
                  </div>
                  <form onSubmit={dayAddTime} className="space-y-3 border-t border-line pt-3">
                    <p className="text-sm font-semibold">Add a busy time</p>
                    <div className="space-y-2">
                      <Label htmlFor="mw-dlabel" className="sr-only">
                        Label
                      </Label>
                      <Input id="mw-dlabel" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Label (optional)" />
                    </div>
                    <TimeFields startT={startT} endT={endT} setStartT={setStartT} setEndT={setEndT} range={range} />
                    {formError && (
                      <p role="alert" className="text-sm text-danger">
                        {formError}
                      </p>
                    )}
                    <Button type="submit" size="sm">
                      Add
                    </Button>
                  </form>
                  <p className="text-xs text-muted-foreground">
                    &ldquo;Free up this day&rdquo; clears your hand-painted times and skips your weekly ones for this date.
                    Calendar events stay.
                  </p>
                </>
              )}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

function Anchor({ rect }: { rect: Rect }) {
  return (
    <PopoverAnchor asChild>
      <span
        aria-hidden
        style={{ position: "fixed", left: rect.left, top: rect.top, width: rect.width, height: rect.height, pointerEvents: "none" }}
      />
    </PopoverAnchor>
  );
}

function TimeFields({
  startT,
  endT,
  setStartT,
  setEndT,
  range,
}: {
  startT: string;
  endT: string;
  setStartT: (v: string) => void;
  setEndT: (v: string) => void;
  range: { start: number; end: number } | { error: string };
}) {
  const overnight = !("error" in range) && range.end > 1440;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="mw-start">Starts</Label>
          <Input id="mw-start" type="time" value={startT} onChange={(e) => setStartT(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="mw-end">Ends</Label>
          <Input id="mw-end" type="time" value={endT} onChange={(e) => setEndT(e.target.value)} />
        </div>
      </div>
      {overnight && !("error" in range) && (
        <p className="flex items-center gap-1.5 text-sm text-ink">
          <Moon className="size-4 text-cypress" aria-hidden /> Overnight: ends {describeEnd(range.end)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setStartT("08:00");
            setEndT("00:00");
          }}
          className="min-h-9 rounded-full border border-line bg-sand px-3 text-xs font-semibold hover:bg-line/60"
        >
          All day
        </button>
        <button
          type="button"
          onClick={() => {
            setStartT("22:00");
            setEndT("02:00");
          }}
          className="min-h-9 rounded-full border border-line bg-sand px-3 text-xs font-semibold hover:bg-line/60"
        >
          10 PM to 2 AM
        </button>
      </div>
      <p className="text-xs text-muted-foreground">An end time before the start means the next morning, up to 8 AM.</p>
    </div>
  );
}

function Legend() {
  const item = "flex items-center gap-1.5";
  const sw = "inline-block h-3 w-5 rounded-[4px]";
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground" aria-label="Legend">
      <li className={item}>
        <span className={cn(sw, "bg-terracotta-deep")} /> This date only
      </li>
      <li className={item}>
        <span className={cn(sw, "bg-terracotta/40")} /> Repeats weekly
      </li>
      <li className={item}>
        <span
          className={cn(sw, "bg-cypress/25")}
          style={{ backgroundImage: "repeating-linear-gradient(135deg, transparent 0 3px, rgba(12,124,141,.30) 3px 6px)" }}
        />{" "}
        From a calendar
      </li>
      <li className={item}>
        <span className={cn(sw, "border border-dashed border-terracotta-deep/60 bg-surface")} /> Freed this week
      </li>
    </ul>
  );
}
