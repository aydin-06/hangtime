import { readableOn } from "@/lib/colors";
import { cn } from "@/lib/utils";

export function MemberAvatar({
  name,
  color,
  className,
  size = 32,
  ring = false,
}: {
  name: string;
  color: string;
  className?: string;
  size?: number;
  ring?: boolean;
}) {
  return (
    <span
      aria-hidden
      title={name}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold leading-none",
        ring && "ring-2 ring-white",
        className,
      )}
      style={{
        width: size,
        height: size,
        background: color,
        color: readableOn(color),
        // Small avatars (calendar faces) need a smaller initial than the 11 px floor.
        fontSize: size < 24 ? Math.max(8, Math.round(size * 0.55)) : Math.max(11, Math.round(size * 0.42)),
      }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
