"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setRsvp } from "@/lib/actions/plans";
import type { RsvpResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const OPTIONS: { value: RsvpResponse; label: string; detailLabel: string }[] = [
  { value: "in", label: "In", detailLabel: "I'm in" },
  { value: "maybe", label: "Maybe", detailLabel: "Maybe" },
  { value: "out", label: "Out", detailLabel: "Out" },
];

/**
 * In / Maybe / Out. Optimistic: updates at once and rolls back on failure.
 * A segmented control: deep-sea outline, the chosen side filled deep sea with sunshine text. `counts` switches to the compact card style ("In · 6"); without it the
 * buttons are the larger plan-detail style ("I'm in").
 */
export function RsvpButtons({
  planId,
  initial,
  counts,
  disabled,
  className,
}: {
  planId: string;
  initial: RsvpResponse | null;
  counts?: Record<RsvpResponse, number>;
  disabled?: boolean;
  className?: string;
}) {
  const [current, setCurrent] = useState<RsvpResponse | null>(initial);
  const [, startTransition] = useTransition();
  const compact = !!counts;

  // Keep the counts honest while the optimistic choice differs from the server's.
  const shown = (v: RsvpResponse) => {
    if (!counts) return 0;
    let n = counts[v];
    if (initial === v) n -= 1;
    if (current === v) n += 1;
    return Math.max(0, n);
  };

  function choose(next: RsvpResponse) {
    if (disabled || next === current) return;
    const prev = current;
    setCurrent(next);
    startTransition(async () => {
      const res = await setRsvp(planId, next);
      if (!res.ok) {
        setCurrent(prev);
        toast.error(res.error);
      }
    });
  }

  return (
    <div role="group" aria-label="Your RSVP" className={cn("flex overflow-hidden rounded-xl border-2 border-ink", className)}>
      {OPTIONS.map(({ value, label, detailLabel }, i) => {
        const on = current === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => choose(value)}
            className={cn(
              "flex-1 font-display font-semibold transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50",
              i > 0 && "border-l-2 border-ink",
              compact ? "min-h-11 text-[0.95rem]" : "min-h-12 text-base",
              on ? "bg-ink text-sun" : "bg-surface text-ink hover:bg-sand",
            )}
          >
            {compact ? `${label} · ${shown(value)}` : detailLabel}
          </button>
        );
      })}
    </div>
  );
}
