"use client";

import { PLAN_COLORS, PLAN_COLOR_KEYS, planColor, type PlanColorKey } from "@/lib/colors";
import { cn } from "@/lib/utils";

/** A small sample of how a plan looks on the calendar in this colour: confirmed is solid, proposed is dashed. */
export function PlanColorSamples({ color }: { color: string }) {
  const c = planColor(color);
  // The same look as on the calendar: an ink outline and a flat offset shadow; proposed plans are hatched.
  const shadow = "2px 2px 0 var(--ink)";
  const hatch = "repeating-linear-gradient(45deg, rgba(255,201,60,.35) 0 2px, transparent 2px 8px), var(--surface)";
  return (
    <div className="flex gap-3" aria-hidden>
      <div className="flex-1 space-y-1">
        <div className="rounded-[9px] border-[1.5px] border-ink p-2" style={{ background: c.solid, color: c.onSolid, boxShadow: shadow }}>
          <p className="truncate text-[13px] font-semibold leading-[18px]">Your plan</p>
          <p className="truncate text-[11px] leading-[15px]">7:00 to 9:00 PM</p>
        </div>
        <p className="text-center text-xs text-muted-foreground">Confirmed</p>
      </div>
      <div className="flex-1 space-y-1">
        <div className="rounded-[9px] border-[1.5px] border-dashed border-ink p-2 text-ink" style={{ background: hatch, boxShadow: shadow }}>
          <p className="truncate text-[13px] font-semibold leading-[18px]">Your plan</p>
          <span className="inline-block rounded-full px-2 py-px text-[10px] font-semibold leading-[1.35]" style={{ background: c.solid, color: c.onSolid }}>
            Needs 2 more
          </span>
        </div>
        <p className="text-center text-xs text-muted-foreground">Proposed</p>
      </div>
    </div>
  );
}

/** "Colour": six round swatches as a radio group, then the two samples. */
export function PlanColorField({ value, onChange }: { value: PlanColorKey; onChange: (v: PlanColorKey) => void }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-sm font-medium">Colour</legend>
      <div className="flex flex-wrap gap-1">
        {PLAN_COLOR_KEYS.map((key) => {
          const on = value === key;
          return (
            <label key={key} className="relative flex size-11 cursor-pointer items-center justify-center">
              <input
                type="radio"
                name="plan-color"
                value={key}
                checked={on}
                onChange={() => onChange(key)}
                aria-label={PLAN_COLORS[key].label}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className={cn(
                  "size-[34px] rounded-full transition-shadow duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2",
                  on && "ring-2 ring-ink ring-offset-2",
                )}
                style={{ background: PLAN_COLORS[key].solid }}
              />
            </label>
          );
        })}
      </div>
      <PlanColorSamples color={value} />
    </fieldset>
  );
}
