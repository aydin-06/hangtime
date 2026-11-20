import Link from "next/link";
import { Play } from "lucide-react";
import type { WallItem } from "@/lib/wall/data";
import { CAPTION, FRAME, NOTE, type LayoutItem } from "@/lib/wall/layout";

// Neutral tones from the concept, used behind photos while they load and for missing images.
const TONES = ["#F1DDB4", "#C9E3E0", "#E7F4F1", "#B5E3DE"];
const toneFor = (id: string) => TONES[id.charCodeAt(id.length - 1) % TONES.length];

/** Each photo frame's offset shadow, in turn: coral, teal, palm. */
const ACCENTS = ["var(--terracotta)", "var(--cypress)", "var(--palm)"];

/** The date and place label on a post's first piece. Decorative: the post title is the accessible name. */
function Tag({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block max-w-[calc(100%+12px)] bg-terracotta-deep px-2.5 py-[5px] text-xs font-semibold uppercase leading-[1.1] tracking-[0.08em] text-white ${className}`}
      style={{ transform: "rotate(3deg)" }}
    >
      {text}
    </span>
  );
}

/** "❤️ 12": the post's top reaction and total, from three reactions. Decoration: the post page has the real list. */
function ReactionBadge({ badge }: { badge: NonNullable<WallItem["badge"]> }) {
  return (
    <span
      aria-hidden
      className="absolute bottom-1.5 right-1.5 z-10 inline-flex items-center gap-1 rounded-full border-2 border-ink bg-surface px-2 py-0.5 text-xs font-bold leading-none text-ink"
    >
      <span>{badge.emoji}</span>
      {badge.total}
    </span>
  );
}

/**
 * One piece of the collage, placed by `layoutWall`. Tapping it opens the post. `badged` is true for the one
 * photo or note per post that carries the reaction badge.
 */
export function WallPiece({ item, at, tagged, badged = false, accent = 0 }: { item: WallItem; at: LayoutItem; tagged: boolean; badged?: boolean; accent?: number }) {
  const style = {
    left: at.x,
    top: at.y,
    width: at.width,
    height: at.height,
    zIndex: at.z,
    "--tilt": `${at.rotate}deg`,
  } as React.CSSProperties;
  const link = "wall-piece block outline-offset-4 focus-visible:outline-2 focus-visible:outline-cypress";
  const label = `${item.title}${item.kind === "video" ? ", video" : ""}`;

  if (item.kind === "photo" || item.kind === "video") {
    return (
      <Link
        href={`/posts/${item.postId}`}
        aria-label={label}
        className={`${link} box-border bg-surface`}
        style={{
          ...style,
          borderWidth: FRAME,
          borderStyle: "solid",
          borderColor: "var(--surface)",
          // An outlined polaroid: a 2 px deep-sea ring around the frame, then a coloured offset shadow.
          boxShadow: `0 0 0 2px var(--ink), 3px 3px 0 2px ${ACCENTS[accent % ACCENTS.length]}`,
        }}
      >
        <span className="relative block size-full overflow-hidden" style={{ background: toneFor(item.id) }}>
          {item.src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.src} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          )}
          {item.kind === "video" && (
            <span aria-hidden className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-ink/70 text-white">
                <Play className="size-5 translate-x-px fill-current" />
              </span>
            </span>
          )}
        </span>
        {at.tape && (
          <span aria-hidden className="absolute -top-3.5 left-[48%] h-6 w-[78px]" style={{ background: "rgba(255,201,60,.75)", transform: "rotate(4deg)" }} />
        )}
        {tagged && <Tag text={item.tag} className="absolute -left-2 -top-2.5" />}
        {badged && item.badge && <ReactionBadge badge={item.badge} />}
      </Link>
    );
  }

  if (item.kind === "note") {
    return (
      <Link
        href={`/posts/${item.postId}`}
        aria-label={label}
        className={`${link} wall-note-shadow box-border bg-sun text-ink`}
        style={{ ...style, padding: `${NOTE.padY}px ${NOTE.padX}px` }}
      >
        {tagged && <span aria-hidden className="mb-1.5 block text-xs font-semibold uppercase leading-5 tracking-[0.08em]">{item.tag}</span>}
        <span className="block font-medium" style={{ fontSize: NOTE.font, lineHeight: `${NOTE.line}px` }}>
          {item.text}
        </span>
        {badged && item.badge && <ReactionBadge badge={item.badge} />}
      </Link>
    );
  }

  // caption: handwriting on the sand, no background
  return (
    <Link
      href={`/posts/${item.postId}`}
      aria-label={label}
      className={`${link} box-border text-ink`}
      style={{ ...style, padding: `${CAPTION.padY}px ${CAPTION.padX}px` }}
    >
      {tagged && <Tag text={item.tag} className="mb-1.5 -ml-1" />}
      <span className="wall-hand block" style={{ fontSize: CAPTION.font, lineHeight: `${CAPTION.line}px` }}>
        {item.text}
      </span>
    </Link>
  );
}
