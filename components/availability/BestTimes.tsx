import Link from "next/link";
import { Button } from "@/components/ui/button";
import { WaveMark } from "@/components/ui/WaveMark";
import type { BestTimeCard } from "@/lib/best-times";

// The count tile uses a sunshine scale (more free = deeper gold) so it doesn't read as the calendar's teal free time.
const TILE_STEPS = ["#FFF3CF", "#FFE59A", "#FFD767", "#FFC93C", "#F2B31A"];

/**
 * "Best times this week": the top free windows as one horizontally scrolling row of compact cards, each with its
 * time, how many are free and a "Plan" button that pre-fills the new-plan form. Nothing at all when there are none.
 */
export function BestTimes({ cards }: { cards: BestTimeCard[] }) {
  if (cards.length === 0) return null;
  return (
    <section aria-labelledby="best-heading" className="space-y-2.5">
      <h2 id="best-heading" className="section-label">
        Best times this week <WaveMark />
      </h2>
      {/* relative: the screen-reader-only text in each card is absolutely positioned and would otherwise escape the row's clipping and make the whole page scroll sideways */}
      <ul className="relative -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
        {cards.map((c) => (
          <li
            key={c.key}
            className="flex w-[17.5rem] shrink-0 snap-start items-center gap-3 rounded-[14px] border-2 border-ink bg-surface py-2.5 pl-3 pr-2.5 shadow-[0_3px_0_var(--line)]"
          >
            <div
              className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-ink font-display font-semibold leading-none"
              style={{ background: TILE_STEPS[c.step], color: "var(--ink)" }}
              aria-hidden
            >
              <span className="text-lg">{c.free}</span>
              <span className="font-sans text-[0.625rem] font-bold">of {c.total}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[0.9375rem] font-semibold">{c.when}</p>
              <p className="truncate text-[0.8125rem] text-muted-foreground">
                {c.who}
                <span className="sr-only">. {c.spoken}</span>
              </p>
            </div>
            <Button asChild className="shrink-0 px-4">
              <Link href={c.href} aria-label={c.aria}>
                Plan
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
