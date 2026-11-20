import Link from "next/link";
import { MapPin } from "lucide-react";
import { planColor } from "@/lib/colors";
import {
  SCALE,
  MIN_PLAN_HEIGHT,
  dayStatusText,
  needsPill,
  planAriaLabel,
  planLines,
  planNeeds,
  planStatusText,
  type PlanPiece,
} from "@/lib/group-blocks";
import { GRID_START_MIN, fmtTimeShort, fmtTimeSpan } from "@/lib/time";
import type { CalendarPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

// An outlined plan: a 1.5 px deep-sea border and a flat 2 px offset shadow. A plan cascaded over another gets the
// shadow on its left too, so its edge still reads.
const SHADOW = "2px 2px 0 var(--ink)";
const SHADOW_CASCADE = "-2px 2px 0 var(--ink)";
// Proposed plans: a sunshine hatch over shell.
const HATCH = "repeating-linear-gradient(45deg, rgba(255,201,60,.35) 0 2px, transparent 2px 8px), var(--surface)";

const heightAt = (piece: PlanPiece, pxPerHour: number) => Math.max(MIN_PLAN_HEIGHT, ((piece.endMin - piece.startMin) / 60) * pxPerHour);

/** The pill: the plan's solid colour with the text that belongs on it (never white on coral). */
function Pill({ children, color, textColor, className }: { children: React.ReactNode; color: string; textColor: string; className?: string }) {
  return (
    <span
      className={cn("inline-block max-w-full truncate rounded-full px-1.5 py-0.5 font-semibold leading-[1.2]", className)}
      style={{ background: color, color: textColor }}
    >
      {children}
    </span>
  );
}

/**
 * One plan on the calendar: a link to the plan page, in its creator's colour. Confirmed plans are solid
 * with white text; proposed plans are white with a dashed border and a "Needs N more" pill. Positioned
 * from the container's --pph (pixels per hour) and --cascade (how far each overlap level shifts it).
 */
export function PlanBlock({
  plan,
  piece,
  dayName,
  now,
  mode,
}: {
  plan: CalendarPlan;
  piece: PlanPiece;
  dayName: string; // "Saturday"
  now: Date;
  mode: "week" | "day";
}) {
  const c = planColor(plan.color);
  const confirmed = plan.status === "confirmed";
  const start = new Date(plan.startsAt);
  const end = new Date(plan.endsAt);
  const past = end <= now;
  const dur = (piece.endMin - piece.startMin) / 60;
  const need = planNeeds(plan.minIn, plan.inCount);

  const textColor = confirmed ? c.onSolid : "var(--ink)";
  const label = planAriaLabel(plan, dayName, `${fmtTimeShort(start)} to ${fmtTimeShort(end)}`);

  const box: React.CSSProperties = {
    top: `calc(var(--pph) * ${(piece.startMin - GRID_START_MIN) / 60})`,
    height: `max(${MIN_PLAN_HEIGHT}px, calc(var(--pph) * ${dur}))`,
    left: `calc(var(--cascade) * ${piece.depth})`,
    right: 0,
    zIndex: 10 + piece.order,
    background: confirmed ? c.solid : HATCH,
    color: textColor,
    borderColor: "var(--ink)",
    boxShadow: piece.depth > 0 ? SHADOW_CASCADE : SHADOW,
  };

  const common = cn(
    "absolute flex flex-col overflow-hidden border-ink text-left no-underline outline-hidden transition-[filter] duration-150 hover:brightness-95 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cypress",
    !confirmed && "border-dashed",
    past && "opacity-55",
  );

  if (mode === "day") {
    const lines = planLines(heightAt(piece, SCALE.day), "day");
    return (
      <Link
        href={`/plans/${plan.id}`}
        aria-label={label}
        title={label}
        className={cn(common, "rounded-[9px] border-[1.5px] p-2 text-inherit hover:text-inherit")}
        style={box}
      >
        <span className="truncate font-display text-[18px] font-semibold leading-[22px]">{plan.title}</span>
        {lines.time && <span className="truncate text-[13px] leading-4">{fmtTimeSpan(start, end)}</span>}
        {lines.place && (
          <span className="flex items-center gap-1 truncate text-[13px] leading-4">
            <MapPin className="size-3 shrink-0" aria-hidden />
            <span className="truncate">{plan.where}</span>
          </span>
        )}
        {lines.status &&
          (confirmed ? (
            <span className="mt-0.5 truncate text-[13px] font-semibold leading-[22px]">{dayStatusText(plan)}</span>
          ) : (
            <span className="mt-0.5">
              <Pill color={c.solid} textColor={c.onSolid} className="text-[12px]">
                {dayStatusText(plan)}
              </Pill>
            </span>
          ))}
      </Link>
    );
  }

  const desktop = planLines(heightAt(piece, SCALE.desktop), "desktop");
  const phone = planLines(heightAt(piece, SCALE.phone), "phone");
  const dStatus = planStatusText(plan, false);
  const pStatus = planStatusText(plan, true);

  return (
    <Link
      href={`/plans/${plan.id}`}
      aria-label={label}
      title={label}
      className={cn(common, "rounded-[7px] border-[1.5px] lg:rounded-[9px]")}
      style={box}
    >
      {/* desktop: each line stays on one line and ends in an ellipsis */}
      <span aria-hidden className="flex min-w-0 flex-col p-1.5 max-lg:hidden">
        <span className="truncate text-[13px] font-semibold leading-[18px]">{plan.title}</span>
        {desktop.time && <span className="truncate text-[11px] leading-[15px]">{fmtTimeSpan(start, end)}</span>}
        {desktop.status &&
          (dStatus.pill ? (
            <span className="mt-0.5">
              <Pill color={c.solid} textColor={c.onSolid} className="text-[10px]">
                {needsPill(need, false)}
              </Pill>
            </span>
          ) : (
            <span className="truncate text-[11px] font-semibold leading-[18px]">{dStatus.text}</span>
          ))}
      </span>

      {/* phone: the title may use two lines; whatever doesn't fit is clipped */}
      <span aria-hidden className="flex min-w-0 flex-col p-[3px] lg:hidden">
        <span className="line-clamp-2 break-words text-[10px] font-semibold leading-3">{plan.title}</span>
        {phone.status &&
          (pStatus.pill ? (
            <span className="mt-px">
              <Pill color={c.solid} textColor={c.onSolid} className="px-[3px] text-[8px] tracking-tight">
                {pStatus.text}
              </Pill>
            </span>
          ) : (
            <span className="truncate text-[9px] font-semibold leading-3">{pStatus.text}</span>
          ))}
      </span>
    </Link>
  );
}
