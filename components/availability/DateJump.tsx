"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover, PopoverAnchor, PopoverArrow, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getPlanDays } from "@/lib/actions/plans";
import { planColor } from "@/lib/colors";
import {
  addMonths,
  focusInMonth,
  monthGrid,
  monthOf,
  monthTitle,
  moveFocus,
  weekTouchesMonth,
  type FocusKey,
  type GridMode,
} from "@/lib/month-grid";
import { fmtDateKey, fmtWeekRange } from "@/lib/time";
import { cn } from "@/lib/utils";

const ARROWS: FocusKey[] = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
const TODAY_RING = "inset 0 0 0 2px var(--terracotta-deep)";

/**
 * The date on the calendar header as a button that opens a month. In week view you tap a week, in day view
 * you tap a day. It only works with date keys, so the browser's time zone never matters.
 */
export function DateJump({
  mode,
  weekStart,
  day,
  todayKey,
  weekPrefix,
  dayPrefix,
  jumpHref,
  jumpLabel,
}: {
  mode: GridMode;
  weekStart: string; // Monday on screen
  day: string; // the day on screen (day view)
  todayKey: string;
  weekPrefix: string;
  dayPrefix: string;
  jumpHref: string; // "This week" or "Today", as the link under the label
  jumpLabel: string;
}) {
  const router = useRouter();
  const anchor = mode === "day" ? day : weekStart;
  const shown = mode === "day" ? fmtDateKey(day, "EEE, MMM d") : fmtWeekRange(weekStart);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(monthOf(anchor));
  const [focus, setFocus] = useState(anchor);
  // Dots by month, kept only while the pop-up is open.
  const [dots, setDots] = useState<Record<string, Record<string, string>>>({});
  const asked = useRef(new Set<string>());
  const cells = useRef(new Map<string, HTMLButtonElement>());
  const wantFocus = useRef(false);

  function onOpenChange(next: boolean) {
    if (next) {
      setMonth(monthOf(anchor));
      setFocus(anchor);
      setDots({});
      asked.current = new Set();
    }
    setOpen(next);
  }

  // Dots arrive after the grid is already showing; a month that failed to load just has none.
  useEffect(() => {
    if (!open || asked.current.has(month)) return;
    asked.current.add(month);
    let live = true;
    getPlanDays(month).then((res) => {
      if (!live || !res.ok) return;
      setDots((d) => ({ ...d, [month]: Object.fromEntries(res.data.map((p) => [p.date, p.color])) }));
    });
    return () => {
      live = false;
      // If the month changed before the answer came, ask again next time it is shown.
      asked.current.delete(month);
    };
  }, [open, month]);

  // Keyboard moves shift focus to the new cell once it has rendered.
  useEffect(() => {
    if (!open || !wantFocus.current) return;
    wantFocus.current = false;
    cells.current.get(focus)?.focus();
  }, [open, focus, month]);

  const weeks = useMemo(() => monthGrid(month), [month]);
  const monthDots = dots[month] ?? {};

  function go(href: string) {
    setOpen(false);
    router.push(href, { scroll: false });
  }

  function showMonth(m: string, nextFocus: string) {
    setMonth(m);
    setFocus(nextFocus);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (ARROWS.includes(e.key as FocusKey)) {
      e.preventDefault();
      const next = moveFocus(focus, mode, e.key as FocusKey);
      if (next === focus) return;
      wantFocus.current = true;
      setFocus(next);
      const nextMonth = mode === "day" ? monthOf(next) : weekTouchesMonth(next, month) ? month : monthOf(next);
      if (nextMonth !== month) setMonth(nextMonth);
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const m = addMonths(month, e.key === "PageUp" ? -1 : 1);
      wantFocus.current = true;
      showMonth(m, focusInMonth(focus, mode, m));
    }
  }

  const triggerName = mode === "day" ? `Choose a day, now ${fmtDateKey(day, "EEEE, MMM d")}` : `Choose a week, now ${shown}`;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* The pop-up hangs from the whole column (date button and the jump link), so its arrow clears the link. */}
      <PopoverAnchor asChild>
        <div className="flex min-w-[5.5rem] flex-col items-center text-center leading-tight lg:min-w-24">
          <PopoverTrigger
            aria-haspopup="dialog"
            aria-label={triggerName}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-sm font-semibold outline-none transition-colors hover:bg-sand focus-visible:ring-2 focus-visible:ring-cypress data-[state=open]:bg-sand lg:text-base"
          >
            <span>{shown}</span>
            <ChevronDown aria-hidden className={cn("size-4 transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")} />
          </PopoverTrigger>
          <Link href={jumpHref} scroll={false} className="-mt-1 text-xs text-cypress underline-offset-4 hover:underline lg:text-sm">
            {jumpLabel}
          </Link>
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="center"
        sideOffset={12}
        collisionPadding={14}
        aria-label={mode === "day" ? "Pick a day" : "Pick a week"}
        onKeyDown={onKeyDown}
        onOpenAutoFocus={(e) => {
          // Start in the grid, on the week or day on screen, not on the month arrow.
          e.preventDefault();
          cells.current.get(focus)?.focus();
        }}
        className="w-[min(340px,calc(100vw-28px))] gap-2.5 rounded-[14px] border-2 border-ink bg-surface p-3.5 pb-3 shadow-[3px_3px_0_var(--ink)] ring-0"
      >
        <PopoverArrow width={16} height={8} className="fill-surface" />
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => showMonth(addMonths(month, -1), focusInMonth(focus, mode, addMonths(month, -1)))}
            className="flex size-11 items-center justify-center rounded-full bg-sand transition-colors hover:bg-line focus-visible:ring-2 focus-visible:ring-cypress focus-visible:outline-none"
          >
            <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={2.2} />
          </button>
          <div aria-live="polite" className="font-display text-[19px] font-semibold">
            {monthTitle(month)}
          </div>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => showMonth(addMonths(month, 1), focusInMonth(focus, mode, addMonths(month, 1)))}
            className="flex size-11 items-center justify-center rounded-full bg-sand transition-colors hover:bg-line focus-visible:ring-2 focus-visible:ring-cypress focus-visible:outline-none"
          >
            <ChevronRight aria-hidden className="size-[18px]" strokeWidth={2.2} />
          </button>
        </div>
        <p className="text-center text-[13px] text-muted-foreground">{mode === "day" ? "Tap a day" : "Tap a week"}</p>
        <div aria-hidden className="grid grid-cols-7 gap-0.5 pb-1">
          {["M", "T", "W", "T", "F", "S", "S"].map((l, i) => (
            <span key={i} className="text-center text-xs font-bold text-muted-foreground">
              {l}
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          {weeks.map((w) =>
            mode === "week" ? (
              <WeekRow
                key={w.monday}
                monday={w.monday}
                cells={w.cells}
                selected={w.monday === weekStart}
                focused={w.monday === focus}
                todayKey={todayKey}
                dots={monthDots}
                setRef={(el) => (el ? cells.current.set(w.monday, el) : cells.current.delete(w.monday))}
                onFocus={() => setFocus(w.monday)}
                onPick={() => go(`${weekPrefix}${w.monday}`)}
              />
            ) : (
              <div key={w.monday} className="grid grid-cols-7 gap-0.5">
                {w.cells.map((k, i) =>
                  k === null ? (
                    <span key={i} />
                  ) : (
                    <DayCell
                      key={k}
                      dateKey={k}
                      selected={k === day}
                      focused={k === focus}
                      today={k === todayKey}
                      dot={monthDots[k]}
                      setRef={(el) => (el ? cells.current.set(k, el) : cells.current.delete(k))}
                      onFocus={() => setFocus(k)}
                      onPick={() => go(`${dayPrefix}${k}`)}
                    />
                  ),
                )}
              </div>
            ),
          )}
        </div>
        <div className="mt-0.5 flex items-center justify-between border-t border-line pt-2">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span aria-hidden className="size-1.5 rounded-full bg-terracotta-deep" />
            Has a plan
            <span aria-hidden className="ml-2 size-3.5 rounded-[5px]" style={{ boxShadow: TODAY_RING }} />
            Today
          </span>
          <button
            type="button"
            onClick={() => go(jumpHref)}
            className="min-h-11 rounded-full bg-sand px-3.5 text-sm font-semibold text-cypress transition-colors hover:bg-line focus-visible:ring-2 focus-visible:ring-cypress focus-visible:outline-none"
          >
            {jumpLabel}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function DayCell({
  dateKey,
  selected,
  focused,
  today,
  dot,
  setRef,
  onFocus,
  onPick,
}: {
  dateKey: string;
  selected: boolean;
  focused: boolean;
  today: boolean;
  dot?: string;
  setRef: (el: HTMLButtonElement | null) => void;
  onFocus: () => void;
  onPick: () => void;
}) {
  const n = Number(dateKey.slice(8));
  const plan = dot !== undefined;
  return (
    <button
      type="button"
      ref={setRef}
      tabIndex={focused ? 0 : -1}
      onFocus={onFocus}
      onClick={onPick}
      aria-label={`${fmtDateKey(dateKey, "EEEE, MMMM d")}${today ? ", today" : ""}${plan ? ", has plans" : ""}`}
      aria-pressed={selected}
      style={today && !selected ? { boxShadow: TODAY_RING } : undefined}
      className={cn(
        "relative flex h-[42px] items-center justify-center rounded-xl text-[15px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-cypress focus-visible:outline-none",
        selected ? "bg-cypress text-white" : "text-ink hover:bg-sand",
      )}
    >
      {n}
      {plan && <Dot color={selected ? "#FFFFFF" : planColor(dot).solid} />}
    </button>
  );
}

function WeekRow({
  monday,
  cells,
  selected,
  focused,
  todayKey,
  dots,
  setRef,
  onFocus,
  onPick,
}: {
  monday: string;
  cells: (string | null)[];
  selected: boolean;
  focused: boolean;
  todayKey: string;
  dots: Record<string, string>;
  setRef: (el: HTMLButtonElement | null) => void;
  onFocus: () => void;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      ref={setRef}
      tabIndex={focused ? 0 : -1}
      onFocus={onFocus}
      onClick={onPick}
      aria-label={`Week of ${fmtDateKey(monday, "MMM d")}`}
      aria-pressed={selected}
      className={cn(
        "grid grid-cols-7 gap-0.5 rounded-[14px] p-0 transition-colors focus-visible:ring-2 focus-visible:ring-cypress focus-visible:outline-none",
        selected ? "bg-cypress text-white shadow-[0_2px_6px_rgba(30,42,38,.2)]" : "text-ink hover:bg-sand",
      )}
    >
      {cells.map((k, i) =>
        k === null ? (
          <span key={i} aria-hidden />
        ) : (
          <span
            key={k}
            aria-hidden
            style={k === todayKey ? { boxShadow: TODAY_RING } : undefined}
            className="relative flex h-[42px] items-center justify-center rounded-xl text-[15px] font-semibold"
          >
            {Number(k.slice(8))}
            {dots[k] !== undefined && <Dot color={selected ? "#FFFFFF" : planColor(dots[k]).solid} />}
          </span>
        ),
      )}
    </button>
  );
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden className="absolute bottom-[5px] left-1/2 -ml-[3px] size-1.5 rounded-full" style={{ background: color }} />;
}
