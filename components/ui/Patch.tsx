import { cn } from "@/lib/utils";

/**
 * A camp patch: a sunshine circle with a stitched (dashed) ring, two lines of Fredoka, tilted a little. Used for
 * trips, milestones and badges. Decoration by default, because the same words usually sit right beside it; pass
 * `decorative={false}` when it is the only place they appear.
 */
export function Patch({
  top,
  bottom,
  rotate = -8,
  decorative = true,
  className,
}: {
  top: string;
  bottom: string;
  rotate?: number;
  decorative?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden={decorative || undefined}
      className={cn(
        "box-border inline-flex size-[70px] shrink-0 flex-col items-center justify-center rounded-full border-2 border-dashed border-ink bg-sun text-center font-display font-bold uppercase leading-[1.05] tracking-[0.06em] text-ink outline-[3px] outline-sun",
        className,
      )}
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      <span className="max-w-[58px] truncate text-[11px]">{top}</span>
      <span className="max-w-[58px] truncate text-[15px] tracking-normal">{bottom}</span>
    </span>
  );
}
