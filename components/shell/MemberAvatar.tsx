"use client";

import { useState } from "react";
import { readableOn } from "@/lib/colors";
import { cn } from "@/lib/utils";

/**
 * A member's circle: their profile photo when they have one, otherwise their coloured initial. If the
 * photo fails to load (for example a signed link that has expired), the initial shows instead.
 */
export function MemberAvatar({
  name,
  color,
  className,
  size = 32,
  ring = false,
  src,
}: {
  name: string;
  color: string;
  className?: string;
  size?: number;
  ring?: boolean;
  /** A signed URL for the member's photo. Without it, or if it fails, the coloured initial is shown. */
  src?: string | null;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const showPhoto = !!src && failed !== src;

  return (
    <span
      aria-hidden
      title={name}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold leading-none",
        ring && "ring-2 ring-surface",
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
      {showPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" draggable={false} className="size-full object-cover" onError={() => setFailed(src)} />
      ) : (
        name.trim().charAt(0).toUpperCase() || "?"
      )}
    </span>
  );
}
