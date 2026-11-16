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

const SHADOW = "0 6px 14px rgba(30,42,38,.2)";
const SHADOW_CASCADE = "-4px 6px 14px rgba(30,42,38,.28)"; // a plan cascaded over another, so its left edge reads

const heightAt = (piece: PlanPiece, pxPerHour: number) => Math.max(MIN_PLAN_HEIGHT, ((piece.endMin - piece.startMin) / 60) * pxPerHour);

/** The pill: the plan's solid colour with white text. */
function Pill({ children, color, className }: { children: React.ReactNode; color: string; className?: string }) {
  return (
    <span
      className={cn("inline-block max-w-full truncate rounded-full px-1.5 py-0.5 font-semibold leading-[1.2] text-white", className)}
      style={{ background: color }}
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

  const textColor = confirmed ? "#FFFFFF" : c.ink;
  const label = planAriaLabel(plan, dayName, `${fmtTimeShort(start)} to ${fmtTimeShort(end)}`);

  const box: React.CSSProperties = {
    top: `calc(var(--pph) * ${(piece.startMin - GRID_START_MIN) / 60})`,
    height: `max(${MIN_PLAN_HEIGHT}px, calc(var(--pph) * ${dur}))`,
    left: `calc(var(--cascade) * ${piece.depth})`,
    right: 0,
    zIndex: 10 + piece.order,
    background: confirmed ? c.solid : "#FFFFFF",
    color: textColor,
    borderColor: c.solid,
    boxShadow: piece.depth > 0 ? SHADOW_CASCADE : SHADOW,
  };

  const common = cn(
    "absolute flex flex-col overflow-hidden text-left no-underline outline-none transition-[filter] duration-150 hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ink",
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
        className={cn(common, "rounded-[9px] p-2 text-inherit hover:text-inherit", !confirmed && "border-[2.5px]", confirmed && "border-0")}
        style={box}
      >
        <span className="truncate font-display text-[18px] leading-[22px]">{plan.title}</span>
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
              <Pill color={c.solid} className="text-[12px]">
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
      className={cn(common, "rounded-[7px] lg:rounded-[9px]", confirmed ? "border-0" : "border-[1.5px] lg:border-[2.5px]")}
      style={box}
    >
      {/* desktop: each line stays on one line and ends in an ellipsis */}
      <span aria-hidden className="flex min-w-0 flex-col p-1.5 max-lg:hidden">
        <span className="truncate text-[13px] font-semibold leading-[18px]">{plan.title}</span>
        {desktop.time && <span className="truncate text-[11px] leading-[15px]">{fmtTimeSpan(start, end)}</span>}
        {desktop.status &&
          (dStatus.pill ? (
            <span className="mt-0.5">
              <Pill color={c.solid} className="text-[10px]">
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
              <Pill color={c.solid} className="px-[3px] text-[8px] tracking-tight">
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
