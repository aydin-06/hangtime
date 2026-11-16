"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setGoing } from "@/lib/actions/trips";
import { cn } from "@/lib/utils";

/** The viewer's two-state control. Instant, no approval. */
export function GoingControl({ tripId, initialGoing, disabled }: { tripId: string; initialGoing: boolean; disabled?: boolean }) {
  const [going, setLocal] = useState(initialGoing);
  const [pending, start] = useTransition();

  function choose(next: boolean) {
    if (next === going || disabled) return;
    setLocal(next);
    start(async () => {
      const res = await setGoing(tripId, next);
      if (!res.ok) {
        setLocal(!next);
        toast.error(res.error);
      }
    });
  }

  const base = "min-h-11 flex-1 rounded-full border px-5 text-[0.9375rem] font-semibold transition-colors duration-150 disabled:opacity-60";
  return (
    <div className="flex gap-2 sm:max-w-sm" role="group" aria-label="Are you going?">
      <button type="button" aria-pressed={going} disabled={pending || disabled} onClick={() => choose(true)} className={cn(base, going ? "border-cypress bg-cypress text-white" : "border-line bg-surface hover:bg-sand")}>
        I&apos;m going
      </button>
      <button type="button" aria-pressed={!going} disabled={pending || disabled} onClick={() => choose(false)} className={cn(base, !going ? "border-ink bg-ink text-white" : "border-line bg-surface hover:bg-sand")}>
        Can&apos;t make it
      </button>
    </div>
  );
}
