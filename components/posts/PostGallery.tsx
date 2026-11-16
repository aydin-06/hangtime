"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { cn } from "@/lib/utils";

export type GalleryItem = {
  id: string;
  kind: "image" | "video";
  url: string | null;
  thumbUrl: string | null;
};

/** Swipeable media gallery with position dots. Videos load metadata only and never autoplay. */
export function PostGallery({ items, title }: { items: GalleryItem[]; title: string }) {
  const scroller = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  if (items.length === 0) return null;

  function go(to: number) {
    const el = scroller.current;
    if (!el) return;
    const i = Math.max(0, Math.min(items.length - 1, to));
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }

  return (
    <section aria-roledescription="carousel" aria-label={`Photos and video from ${title}`} className="relative overflow-hidden rounded-2xl bg-ink/5">
      <ul
        ref={scroller}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
      >
        {items.map((it, i) => (
          <li
            key={it.id}
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${items.length}`}
            className="flex min-h-64 w-full shrink-0 snap-center items-center justify-center"
          >
            {it.kind === "image" ? (
              it.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.url} alt={title} className="max-h-[70dvh] w-full object-contain" loading={i === 0 ? "eager" : "lazy"} />
              ) : (
                <span className="p-10 text-sm text-muted-foreground">This photo isn&apos;t available.</span>
              )
            ) : broken[it.id] || !it.url ? (
              <span className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
                <Play className="size-8" aria-hidden />
                This video can&apos;t play in this browser.
              </span>
            ) : (
              <video
                controls
                playsInline
                preload="metadata"
                poster={it.thumbUrl ?? undefined}
                src={it.url}
                className="max-h-[70dvh] w-full bg-ink"
                onError={() => setBroken((b) => ({ ...b, [it.id]: true }))}
              >
                <track kind="captions" />
              </video>
            )}
          </li>
        ))}
      </ul>

      {items.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous"
            onClick={() => go(index - 1)}
            disabled={index === 0}
            className="absolute left-2 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface/90 shadow disabled:opacity-0 lg:flex"
          >
            <ChevronLeft aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Next"
            onClick={() => go(index + 1)}
            disabled={index === items.length - 1}
            className="absolute right-2 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface/90 shadow disabled:opacity-0 lg:flex"
          >
            <ChevronRight aria-hidden />
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center gap-1.5" aria-hidden>
            {items.map((it, i) => (
              <span key={it.id} className={cn("size-2 rounded-full bg-white/70 shadow", i === index && "bg-white ring-2 ring-ink/30")} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
