import Link from "next/link";
import type { BestTimeCard } from "@/lib/best-times";

// The count tile uses a gold scale (more free = deeper gold) so it doesn't read as the calendar's green free time.
const TILE_STEPS = ["#F8EBC9", "#F5DC9C", "#F2C766", "#E8AC3A", "#D6911A"];

/**
 * "Best times this week": the top free windows as one horizontally scrolling row of compact cards, each with its
 * time, how many are free and a "Plan" button that pre-fills the new-plan form. Nothing at all when there are none.
 */
export function BestTimes({ cards }: { cards: BestTimeCard[] }) {
  if (cards.length === 0) return null;
  return (
    <section aria-labelledby="best-heading" className="space-y-2.5">
      <h2 id="best-heading" className="font-sans text-[0.8125rem] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
        Best times this week
      </h2>
      {/* relative: the screen-reader-only text in each card is absolutely positioned and would otherwise escape the row's clipping and make the whole page scroll sideways */}
      <ul className="relative -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
        {cards.map((c) => (
          <li
            key={c.key}
            className="flex w-[17.5rem] shrink-0 snap-start items-center gap-3 rounded-2xl border border-line bg-surface py-2.5 pl-3 pr-2.5 shadow-[0_1px_2px_rgba(30,42,38,.06)]"
          >
            <div
              className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl font-semibold leading-none"
              style={{ background: TILE_STEPS[c.step], color: "#1E2A26" }}
              aria-hidden
            >
              <span className="text-lg">{c.free}</span>
              <span className="text-[0.625rem] font-medium">of {c.total}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.9375rem] font-semibold">{c.when}</p>
              <p className="truncate text-[0.8125rem] text-muted-foreground">
                {c.who}
                <span className="sr-only">. {c.spoken}</span>
              </p>
            </div>
            <Link
              href={c.href}
              aria-label={c.aria}
              className="inline-flex h-11 shrink-0 items-center rounded-full bg-cypress px-4 text-sm font-semibold text-white no-underline transition-colors duration-150 hover:bg-cypress/90 hover:text-white"
            >
              Plan
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
