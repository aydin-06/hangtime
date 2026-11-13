"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Eraser } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { saveBusyDays } from "@/lib/actions/availability";
import { setShareDetails } from "@/lib/actions/profile";
import {
  type Block,
  blockAt,
  cellsBetween,
  copyDay,
  deleteBlockAt,
  eraseSlot,
  isBusy,
  paintSlot,
  replaceDays,
  rowToMin,
  setBlockLabel,
} from "@/lib/blocks";
import { DAY_NAMES, DAY_NAMES_LONG, GRID_ROWS, minutesLabel } from "@/lib/time";
import { cn } from "@/lib/utils";

type Cell = { day: number; row: number };

type Drag = {
  mode: "paint" | "erase";
  start: Cell;
  last: Cell;
  moved: boolean;
  days: Set<number>;
};

export function WeekGrid({
  initialBlocks,
  initialShare,
}: {
  initialBlocks: Block[];
  initialShare: boolean;
}) {
  const [blocks, setBlocks] = useState<Block[]>(initialBlocks);
  const blocksRef = useRef(blocks);
  const savedRef = useRef(initialBlocks);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const gridRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const [focus, setFocus] = useState<Cell>({ day: 0, row: 0 });
  const [share, setShare] = useState(initialShare);
  const [confirmClear, setConfirmClear] = useState(false);
  const [editor, setEditor] = useState<{
    cell: Cell;
    rect: { left: number; top: number; width: number; height: number };
  } | null>(null);
  const [labelDraft, setLabelDraft] = useState("");

  const update = useCallback((fn: (b: Block[]) => Block[]) => {
    blocksRef.current = fn(blocksRef.current);
    setBlocks(blocksRef.current);
  }, []);

  /** Persist the given days. Saves run in order; a failure rolls those days back. */
  const commit = useCallback(
    (days: number[]) => {
      const payload = blocksRef.current.filter((b) => days.includes(b.day));
      chain.current = chain.current.then(async () => {
        const res = await saveBusyDays({
          days,
          blocks: payload.map((b) => ({
            day_of_week: b.day,
            start_min: b.start,
            end_min: b.end,
            label: b.label,
          })),
        });
        if (res.ok) {
          savedRef.current = replaceDays(savedRef.current, payload, days);
        } else {
          toast.error(`Couldn't save: ${res.error}`);
          update((cur) => replaceDays(cur, savedRef.current, days));
        }
      });
    },
    [update],
  );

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
    update((b) => (mode === "paint" ? paintSlot(b, c.day, c.row) : eraseSlot(b, c.day, c.row)));
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const c = cellFromPoint(e.clientX, e.clientY);
    if (!c) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const busy = isBusy(blocksRef.current, c.day, c.row);
    drag.current = { mode: busy ? "erase" : "paint", start: c, last: c, moved: false, days: new Set([c.day]) };
    setFocus(c);
    // Painting starts immediately. Erasing waits: a tap on a busy block edits its label.
    if (!busy) apply("paint", c);
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const c = cellFromPoint(e.clientX, e.clientY);
    if (!c || (c.day === d.last.day && c.row === d.last.row)) return;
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
      update((cur) => replaceDays(cur, savedRef.current, [...d.days]));
      return;
    }
    if (d.mode === "erase" && !d.moved) {
      openEditor(d.start);
      return;
    }
    commit([...d.days]);
  }

  function openEditor(cell: Cell) {
    const b = blockAt(blocksRef.current, cell.day, cell.row);
    if (!b) return;
    const el = document.getElementById(`wk-${cell.day}-${cell.row}`);
    const r = el?.getBoundingClientRect();
    if (!r) return;
    setLabelDraft(b.label ?? "");
    setEditor({ cell, rect: { left: r.left, top: r.top, width: r.width, height: r.height } });
  }

  function onKeyDown(e: React.KeyboardEvent, c: Cell) {
    const move = (dd: number, dr: number) => {
      e.preventDefault();
      const next = {
        day: Math.max(0, Math.min(6, c.day + dd)),
        row: Math.max(0, Math.min(GRID_ROWS - 1, c.row + dr)),
      };
      setFocus(next);
      document.getElementById(`wk-${next.day}-${next.row}`)?.focus();
    };
    if (e.key === "ArrowLeft") move(-1, 0);
    else if (e.key === "ArrowRight") move(1, 0);
    else if (e.key === "ArrowUp") move(0, -1);
    else if (e.key === "ArrowDown") move(0, 1);
    else if (e.key === " ") {
      e.preventDefault();
      apply(isBusy(blocksRef.current, c.day, c.row) ? "erase" : "paint", c);
      commit([c.day]);
    } else if (e.key === "Enter") {
      e.preventDefault();
      openEditor(c);
    }
  }

  function saveLabel() {
    if (!editor) return;
    const { day, row } = editor.cell;
    update((b) => setBlockLabel(b, day, row, labelDraft));
    commit([day]);
    setEditor(null);
  }

  function removeBlock() {
    if (!editor) return;
    const { day, row } = editor.cell;
    update((b) => deleteBlockAt(b, day, row));
    commit([day]);
    setEditor(null);
  }

  function copyMonday() {
    update((b) => copyDay(b, 0, [1, 2, 3, 4]));
    commit([1, 2, 3, 4]);
    toast.success("Copied Monday to Tuesday through Friday");
  }

  function clearAll() {
    update(() => []);
    commit([0, 1, 2, 3, 4, 5, 6]);
    setConfirmClear(false);
  }

  async function toggleShare(next: boolean) {
    setShare(next);
    const res = await setShareDetails(next);
    if (!res.ok) {
      setShare(!next);
      toast.error(res.error);
    }
  }

  const isEmpty = blocks.length === 0;

  return (
    <div className="space-y-4">
      <div className="card-surface flex items-center justify-between gap-4 p-4">
        <div>
          <Label htmlFor="share-details" className="text-base font-semibold">
            Show what I&apos;m busy with
          </Label>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Friends see only &lsquo;busy&rsquo; unless you turn this on.
          </p>
        </div>
        <Switch id="share-details" checked={share} onCheckedChange={toggleShare} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={copyMonday} disabled={isEmpty}>
          <Copy /> Copy Monday to weekdays
        </Button>
        <Button type="button" variant="outline" onClick={() => setConfirmClear(true)} disabled={isEmpty}>
          <Eraser /> Clear all
        </Button>
      </div>

      {isEmpty && (
        <p className="rounded-2xl bg-sand px-4 py-3 text-sm text-muted-foreground">
          Paint the times you&apos;re busy. Tap and drag over the grid; start on a painted block and
          drag to erase.
        </p>
      )}

      <div className="card-surface overflow-hidden p-3">
        {/* Day headers */}
        <div className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] pb-1 text-center text-xs font-semibold text-muted-foreground">
          <span />
          {DAY_NAMES.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-[2.75rem_minmax(0,1fr)]">
          {/* Hour labels: swipe here to scroll the page on a phone */}
          <div aria-hidden className="grid" style={{ gridTemplateRows: `repeat(${GRID_ROWS}, 1.75rem)` }}>
            {Array.from({ length: GRID_ROWS }, (_, r) => {
              const m = rowToMin(r);
              return (
                <span key={r} className="-mt-1.5 pr-2 text-right text-[0.7rem] leading-none text-muted-foreground">
                  {m % 60 === 0 ? minutesLabel(m) : ""}
                </span>
              );
            })}
          </div>

          {/* Paint surface */}
          <div
            ref={gridRef}
            role="grid"
            aria-label="Weekly busy times. Arrow keys move, space toggles busy, enter edits a label."
            aria-rowcount={GRID_ROWS}
            aria-colcount={7}
            className="paint-surface grid grid-cols-7 overflow-hidden rounded-lg border border-line bg-sand"
            style={{ gridTemplateRows: `repeat(${GRID_ROWS}, 1.75rem)` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => finish(false)}
            onPointerCancel={() => finish(true)}
          >
            {Array.from({ length: GRID_ROWS }, (_, row) =>
              Array.from({ length: 7 }, (_, day) => {
                const block = blockAt(blocks, day, row);
                const m = rowToMin(row);
                const isStart = !!block && block.start === m;
                const isEnd = !!block && block.end === m + 30;
                const active = focus.day === day && focus.row === row;
                return (
                  <div
                    key={`${day}-${row}`}
                    id={`wk-${day}-${row}`}
                    role="gridcell"
                    aria-label={`${DAY_NAMES_LONG[day]} ${minutesLabel(m)}, ${block ? `busy${block.label ? `: ${block.label}` : ""}` : "free"}`}
                    aria-selected={!!block}
                    tabIndex={active ? 0 : -1}
                    onFocus={() => setFocus({ day, row })}
                    onKeyDown={(e) => onKeyDown(e, { day, row })}
                    className={cn(
                      "relative border-l border-line/70 outline-none first:border-l-0 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-cypress focus-visible:ring-inset",
                      day === 0 && "border-l-0",
                      m % 60 === 0 ? "border-t border-line" : "border-t border-line/40",
                      row === 0 && "border-t-0",
                      block && "border-t-0 bg-terracotta-deep",
                      block && isStart && "rounded-t-md",
                      block && isEnd && "rounded-b-md",
                      block && "mx-[1px]",
                    )}
                  >
                    {block && isStart && block.label && (
                      <span className="pointer-events-none absolute inset-x-1 top-0.5 truncate text-[0.65rem] font-semibold leading-tight text-white">
                        {block.label}
                      </span>
                    )}
                  </div>
                );
              }),
            )}
          </div>
        </div>
      </div>

      <Popover open={!!editor} onOpenChange={(o) => !o && setEditor(null)}>
        {editor && (
          <PopoverAnchor asChild>
            <span
              aria-hidden
              style={{
                position: "fixed",
                left: editor.rect.left,
                top: editor.rect.top,
                width: editor.rect.width,
                height: editor.rect.height,
                pointerEvents: "none",
              }}
            />
          </PopoverAnchor>
        )}
        <PopoverContent align="center" className="w-72 rounded-2xl border border-line bg-surface p-4">
          {editor && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveLabel();
              }}
              className="space-y-3"
            >
              <Label htmlFor="block-label">
                {DAY_NAMES_LONG[editor.cell.day]}, label this block
              </Label>
              <Input
                id="block-label"
                value={labelDraft}
                maxLength={40}
                placeholder="CS 106B, practice, work…"
                onChange={(e) => setLabelDraft(e.target.value)}
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                Only shown to friends if you turn on &ldquo;Show what I&apos;m busy with&rdquo;.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm">
                  Save
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setLabelDraft("");
                    update((b) => setBlockLabel(b, editor.cell.day, editor.cell.row, null));
                    commit([editor.cell.day]);
                    setEditor(null);
                  }}
                >
                  Clear label
                </Button>
                <Button type="button" size="sm" variant="outline" className="text-danger" onClick={removeBlock}>
                  Delete block
                </Button>
              </div>
            </form>
          )}
        </PopoverContent>
      </Popover>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear your whole week?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes every recurring busy block. One-off conflicts stay.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my week</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={clearAll}>
              Clear all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
