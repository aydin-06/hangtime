"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setRsvp } from "@/lib/actions/plans";
import type { RsvpResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const OPTIONS: { value: RsvpResponse; label: string; detailLabel: string; active: string }[] = [
  {
    value: "in",
    label: "In",
    detailLabel: "I'm in",
    active: "border-terracotta-deep bg-terracotta-deep text-white",
  },
  { value: "maybe", label: "Maybe", detailLabel: "Maybe", active: "border-sun bg-sun text-ink" },
  { value: "out", label: "Out", detailLabel: "Out", active: "border-ink bg-ink text-white" },
];

/**
 * In / Maybe / Out. Optimistic: updates at once and rolls back on failure.
 * `counts` switches to the compact card style ("In · 6"); without it the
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
    <div role="group" aria-label="Your RSVP" className={cn("flex gap-2", className)}>
      {OPTIONS.map(({ value, label, detailLabel, active }) => {
        const on = current === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => choose(value)}
            className={cn(
              "flex-1 rounded-full border font-semibold transition-all duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50",
              compact ? "min-h-11 text-[0.95rem]" : "min-h-12 text-base",
              on
                ? active
                : cn("border-line text-ink hover:bg-sand", compact ? "bg-paper" : "bg-surface"),
            )}
          >
            {compact ? `${label} · ${shown(value)}` : detailLabel}
          </button>
        );
      })}
    </div>
  );
}
