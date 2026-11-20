import Link from "next/link";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";

// Neutral tones from the concept, shown behind photos while they load and for missing images (same as the Home wall).
const TONES = ["#F1DDB4", "#C9E3E0", "#E7F4F1", "#B5E3DE"];
export const toneFor = (id: string) => TONES[id.charCodeAt(id.length - 1) % TONES.length];

const tilt = (deg: number) => ({ "--tilt": `${deg}deg` }) as React.CSSProperties;

/** A strip of yellow tape. Decoration only. */
export function Tape({ className, deg = 8, style }: { className?: string; deg?: number; style?: React.CSSProperties }) {
  return <span aria-hidden className={cn("pointer-events-none absolute block", className)} style={{ background: "rgba(255,201,60,.75)", transform: `rotate(${deg}deg)`, ...style }} />;
}

/** "NOV 14 · THE DISH": the terracotta date tag, taped on. Decoration: the story carries the accessible text. */
export function DateTag({ text, deg, className }: { text: string; deg: number; className?: string }) {
  return (
    <span aria-hidden className={cn("pointer-events-none absolute z-20 block max-w-[78%]", className)} style={{ transform: `rotate(${deg}deg)` }}>
      <span className="block truncate bg-terracotta-deep px-2.5 py-[5px] text-[11px] font-semibold uppercase leading-[1.1] tracking-[0.1em] text-white">{text}</span>
      <Tape className="-right-9 top-0 h-[14px] w-12" deg={-12} />
    </span>
  );
}

/** The round "9 OF 10 SHOWED" stamp. Decoration; a screen-reader line says the same elsewhere. */
export function TurnoutStamp({ there, total, className, style }: { there: number; total: number; className?: string; style?: React.CSSProperties }) {
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute z-30 flex size-[72px] flex-col items-center justify-center rounded-full border-[3px] border-terracotta-deep bg-white/85 text-terracotta-deep", className)}
      style={{ transform: "rotate(-12deg)", ...style }}
    >
      <span className="text-[13px] font-extrabold leading-none tracking-wide">
        {there} OF {total}
      </span>
      <span className="mt-1 text-[9px] font-bold leading-none tracking-[0.14em]">SHOWED</span>
    </span>
  );
}

export function PlayBadge() {
  return (
    <span aria-hidden className="absolute inset-0 flex items-center justify-center">
      <span className="flex size-11 items-center justify-center rounded-full text-white" style={{ background: "rgba(14,59,74,.7)" }}>
        <Play className="size-5 translate-x-px fill-current" />
      </span>
    </span>
  );
}

/** What a photo or poster looks like inside a frame: the image (or a tone while missing) and, for video, the play badge. */
export function Media({
  item,
  alt,
  eager,
  ratio,
  className,
}: {
  item: { id: string; kind: "image" | "video"; thumbUrl: string | null };
  alt: string;
  eager: boolean;
  ratio: number; // height / width
  className?: string;
}) {
  return (
    <span className={cn("relative block w-full overflow-hidden", className)} style={{ aspectRatio: `${1 / ratio}`, background: toneFor(item.id) }}>
      {item.thumbUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.thumbUrl} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" className="size-full object-cover" />
      )}
      {item.kind === "video" && <PlayBadge />}
    </span>
  );
}

/** A white-framed photo that opens the post, tilted, with a 150 ms lift on hover. */
export function FramedPhoto({
  href,
  item,
  alt,
  eager,
  ratio,
  deg,
  className,
  children,
  label,
}: {
  href: string;
  item: { id: string; kind: "image" | "video"; thumbUrl: string | null };
  alt: string;
  eager: boolean;
  ratio: number;
  deg: number;
  className?: string;
  children?: React.ReactNode;
  label?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn("scrap-piece scrap-frame-shadow relative box-border block border-2 border-ink bg-surface p-2 outline-offset-4 focus-visible:outline-2 focus-visible:outline-cypress", className)}
      style={tilt(deg)}
    >
      <Media item={item} alt={label ? "" : alt} eager={eager} ratio={ratio} />
      {children}
    </Link>
  );
}

/** Up to three small thumbnails on a dark strip, "+N" when there are more. One link for the whole strip. */
export function FilmStrip({
  href,
  items,
  more,
  label,
  deg,
  className,
}: {
  href: string;
  items: { id: string; kind: "image" | "video"; thumbUrl: string | null }[];
  more: number;
  label: string;
  deg: number;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn("scrap-piece relative flex max-w-full items-center gap-1.5 bg-ink p-1.5 outline-offset-4 focus-visible:outline-2 focus-visible:outline-cypress", className)}
      style={tilt(deg)}
    >
      {items.map((it) => (
        <span key={it.id} className="relative block h-[70px] w-24 min-w-0 shrink overflow-hidden" style={{ background: toneFor(it.id) }}>
          {it.thumbUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.thumbUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          )}
          {it.kind === "video" && (
            <span aria-hidden className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-7 items-center justify-center rounded-full text-white" style={{ background: "rgba(14,59,74,.7)" }}>
                <Play className="size-3.5 translate-x-px fill-current" />
              </span>
            </span>
          )}
        </span>
      ))}
      {more > 0 && (
        <span aria-hidden className="shrink-0 px-1.5 text-sm font-bold text-white">
          +{more}
        </span>
      )}
    </Link>
  );
}

/** "Trip · Big Sur": a white chip that filters the Scrapbook to that trip. */
export function TripChip({ slug, name, deg, className }: { slug: string; name: string; deg: number; className?: string }) {
  return (
    <Link
      href={`/scrapbook?trip=${slug}`}
      className={cn(
        "scrap-piece relative z-30 inline-flex items-center rounded-full border-2 border-ink bg-surface px-3 py-1 text-xs font-bold text-ink no-underline after:absolute after:-inset-2 after:content-[''] hover:text-ink",
        className,
      )}
      style={tilt(deg)}
    >
      Trip · {name}
    </Link>
  );
}

const SIGN = "scrap-hand text-[20px] leading-none text-[#1E4A7A]";

/** The poster's first name as a handwritten signature. */
export function Signature({ name, className }: { name: string | null; className?: string }) {
  if (!name) return null;
  return <span className={cn(SIGN, className)}>— {name}</span>;
}

/** The story as a white lined index card, with the title, up to 8 lines of the description and the signature. */
export function IndexCard({
  href,
  title,
  titleId,
  body,
  name,
  cut,
  deg,
  className,
  children,
}: {
  href: string;
  title: string;
  titleId: string;
  body: string;
  name: string | null;
  cut: boolean;
  deg: number;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("scrap-piece scrap-note-shadow relative bg-white px-4 pb-3 pt-6", className)} style={tilt(deg)}>
      <Tape className="-top-2.5 left-1/2 h-5 w-20 -translate-x-1/2" deg={-2} style={{ background: "rgba(242,184,75,.45)" }} />
      <h3 id={titleId} className="scrap-hand border-b border-[#E9A08A] pb-1 text-[24px] leading-[1.15] text-ink">
        <Link href={href} className="text-ink no-underline hover:text-ink">
          {title}
        </Link>
      </h3>
      <p className="scrap-lines mt-[2px] line-clamp-8 whitespace-pre-wrap break-words text-sm leading-[22px] text-ink">{body}</p>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <Signature name={name} />
        {cut && (
          <Link href={href} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-cypress underline-offset-4 hover:underline">
            Keep reading
          </Link>
        )}
      </div>
      {children}
    </div>
  );
}

/** A short story as a yellow sticky note. */
export function StickyNote({
  href,
  title,
  titleId,
  body,
  name,
  deg,
  className,
  children,
}: {
  href: string;
  title: string;
  titleId: string;
  body: string;
  name: string | null;
  deg: number;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("scrap-piece scrap-note-shadow relative w-[190px] max-w-full bg-sun p-3.5 text-ink", className)} style={tilt(deg)}>
      <h3 id={titleId} className="scrap-hand text-[24px] leading-[1.1]">
        <Link href={href} className="text-ink no-underline hover:text-ink">
          {title}
        </Link>
      </h3>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-[1.4]">{body}</p>
      <Signature name={name} className="mt-1.5 block" />
      {children}
    </div>
  );
}

/** No description: the title alone, handwritten. */
export function HandTitle({ href, title, titleId, className }: { href: string; title: string; titleId: string; className?: string }) {
  return (
    <h3 id={titleId} className={cn("scrap-hand text-[26px] leading-[1.15] text-ink", className)}>
      <Link href={href} className="inline-flex min-h-11 items-center text-ink no-underline hover:text-ink">
        {title}
      </Link>
    </h3>
  );
}
