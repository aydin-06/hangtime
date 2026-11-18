import { GRID_END_MIN, GRID_START_MIN, DAY_NAMES, DAY_NAMES_LONG, minutesLabel } from "@/lib/time";
import type { Block } from "@/lib/blocks";
import { cn } from "@/lib/utils";

const SPAN = GRID_END_MIN - GRID_START_MIN; // 960 minutes, 8 AM to midnight
const HOURS = Array.from({ length: SPAN / 60 }, (_, i) => GRID_START_MIN / 60 + i);

function Layer({ blocks, className, day }: { blocks: Block[]; className: string; day: number }) {
  return (
    <>
      {blocks
        .filter((b) => b.day === day)
        .map((b, i) => (
          <div
            key={`${b.start}-${b.end}-${i}`}
            aria-hidden
            className={cn("absolute inset-x-px overflow-hidden rounded-[5px]", className)}
            style={{ top: `${((b.start - GRID_START_MIN) / SPAN) * 100}%`, height: `${((b.end - b.start) / SPAN) * 100}%` }}
          />
        ))}
    </>
  );
}

/**
 * The weekly grid, read-only: the week's days across, 8 AM to midnight down. Your current weekly schedule is
 * faded; the blocks you are about to add are solid terracotta; just-this-week blocks have a dashed outline.
 */
export function SchedulePreview({ current, weekly, oneOff }: { current: Block[]; weekly: Block[]; oneOff: Block[] }) {
  return (
    <figure className="space-y-2">
      <div
        role="img"
        aria-label={`Week preview: ${current.length} current weekly ${current.length === 1 ? "block" : "blocks"}, ${weekly.length} new weekly, ${oneOff.length} just this week.`}
        className="grid grid-cols-[2rem_repeat(7,minmax(0,1fr))] gap-x-px rounded-lg border border-line bg-sand p-1.5 text-[0.625rem] text-muted-foreground"
      >
        <span aria-hidden />
        {DAY_NAMES.map((d, i) => (
          <span key={d} title={DAY_NAMES_LONG[i]} className="pb-1 text-center font-semibold">
            {d}
          </span>
        ))}

        <div aria-hidden className="relative h-[22rem]">
          {HOURS.filter((h) => h % 2 === 0).map((h) => (
            <span key={h} className="absolute right-1 -translate-y-1/2 leading-none first:translate-y-0" style={{ top: `${((h * 60 - GRID_START_MIN) / SPAN) * 100}%` }}>
              {minutesLabel(h * 60).replace(":00", "").replace(" AM", "a").replace(" PM", "p")}
            </span>
          ))}
        </div>
        {DAY_NAMES.map((_, day) => (
          <div
            key={day}
            aria-hidden
            className="relative h-[22rem] rounded-sm bg-surface/70"
            style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent calc(6.25% - 1px), rgba(30,42,38,.08) calc(6.25% - 1px), rgba(30,42,38,.08) 6.25%)" }}
          >
            <Layer blocks={current} day={day} className="bg-terracotta-deep/25" />
            <Layer blocks={weekly} day={day} className="bg-terracotta" />
            <Layer blocks={oneOff} day={day} className="border-2 border-dashed border-white/90 bg-terracotta" />
          </div>
        ))}
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-sm bg-terracotta-deep/25" /> Your schedule now
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-sm bg-terracotta" /> New, every week
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-4 rounded-sm border-2 border-dashed border-white/90 bg-terracotta ring-1 ring-terracotta" /> Just this week
        </span>
      </figcaption>
    </figure>
  );
}
