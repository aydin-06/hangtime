"use client";

import { Check } from "lucide-react";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { sliderLabel, peopleLabel } from "@/lib/calendar-prefs";
import { cn } from "@/lib/utils";

type Person = { id: string; name: string; color: string; avatarUrl?: string | null };

/** The small key at the left of a filter chip: what that layer looks like on the calendar. */
function Key({ kind }: { kind: "free" | "confirmed" | "proposed" }) {
  if (kind === "free") return <span aria-hidden className="block size-3 shrink-0 rounded-[4px] bg-[#5FC1C4]" />;
  if (kind === "confirmed") return <span aria-hidden className="block size-3 shrink-0 rounded-[4px] bg-terracotta" />;
  return <span aria-hidden className="block size-3 shrink-0 rounded-[4px] border-[1.5px] border-dashed border-ink bg-surface" />;
}

/** A show/hide chip. On: shell with a 2 px deep-sea outline. Off: no fill, a faint outline, muted text, key at 35%. */
export function FilterChip({
  kind,
  label,
  on,
  onToggle,
}: {
  kind: "free" | "confirmed" | "proposed";
  label: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border-2 px-3 font-display text-[0.8125rem] font-semibold transition-colors duration-150 lg:h-10",
        on ? "border-ink bg-surface text-ink" : "border-line bg-transparent text-muted-foreground hover:bg-sand",
      )}
    >
      <span className={cn("flex", !on && "opacity-35")}>
        <Key kind={kind} />
      </span>
      {label}
    </button>
  );
}

/** The fewest people who must be free for a tile to show in green. */
export function MinFreeSlider({
  value,
  max,
  disabled,
  onChange,
}: {
  value: number;
  max: number;
  disabled: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2", disabled && "opacity-35")}>
      <label className="sr-only" htmlFor="min-free">
        Fewest people free to show
      </label>
      <input
        id="min-free"
        type="range"
        min={1}
        max={Math.max(1, max)}
        step={1}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 w-[92px] cursor-pointer accent-cypress disabled:cursor-default lg:h-9"
      />
      <span className="w-[62px] text-[0.8125rem] font-semibold tabular-nums text-ink" aria-live="polite">
        {sliderLabel(value, max)}
      </span>
    </span>
  );
}

/** The People button and its popover of member toggles (nobody toggled means everyone). */
export function PeopleFilter({
  members,
  selected,
  onToggle,
  onClear,
}: {
  members: Person[];
  selected: string[];
  onToggle: (id: string) => void;
  onClear: () => void;
}) {
  const label = peopleLabel(selected.length, members.length);
  const limited = label !== "People";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border-2 px-3.5 font-display text-[0.8125rem] font-semibold transition-colors duration-150 lg:h-10",
            limited ? "border-ink bg-surface text-ink" : "border-line bg-transparent text-ink hover:bg-sand",
          )}
        >
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70dvh] w-64 overflow-y-auto p-2">
        <div className="flex items-center justify-between px-2 pb-1">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">Limit to</p>
          <button type="button" onClick={onClear} disabled={!limited} className="min-h-8 text-xs font-semibold text-cypress disabled:opacity-40">
            Everyone
          </button>
        </div>
        <ul className="space-y-0.5" role="group" aria-label="Limit the calendar to these people">
          {members.map((m) => {
            const on = selected.includes(m.id);
            return (
              <li key={m.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggle(m.id)}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 text-left text-sm font-medium transition-colors duration-150 hover:bg-sand"
                >
                  <MemberAvatar name={m.name} color={m.color} size={28} src={m.avatarUrl} />
                  <span className="flex-1 truncate">{m.name}</span>
                  {on && <Check className="size-4 text-cypress" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
