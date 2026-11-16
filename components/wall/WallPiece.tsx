import Link from "next/link";
import { Play } from "lucide-react";
import type { WallItem } from "@/lib/wall/data";
import { CAPTION, FRAME, NOTE, type LayoutItem } from "@/lib/wall/layout";

// Neutral tones from the concept, used behind photos while they load and for missing images.
const TONES = ["#E4D5BA", "#C9D9D6", "#D5E0D2", "#A9C4B4"];
const toneFor = (id: string) => TONES[id.charCodeAt(id.length - 1) % TONES.length];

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

/** One piece of the collage, placed by `layoutWall`. Tapping it opens the post. */
export function WallPiece({ item, at, tagged }: { item: WallItem; at: LayoutItem; tagged: boolean }) {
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
      <Link href={`/posts/${item.postId}`} aria-label={label} className={`${link} wall-photo-shadow box-border bg-white`} style={{ ...style, borderWidth: FRAME, borderStyle: "solid", borderColor: "#fff" }}>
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
          <span aria-hidden className="absolute -top-3.5 left-[48%] h-6 w-[78px]" style={{ background: "rgba(242,184,75,.75)", transform: "rotate(4deg)" }} />
        )}
        {tagged && <Tag text={item.tag} className="absolute -left-2 -top-2.5" />}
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
