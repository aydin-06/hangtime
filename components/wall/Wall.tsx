"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { loadWall } from "@/lib/actions/wall";
import type { WallItem } from "@/lib/wall/data";
import { layoutWall, type LayoutInput } from "@/lib/wall/layout";
import { WallPiece } from "./WallPiece";

/** The collage itself: measures its own width, lays pieces out, and loads older ones on request. */
export function Wall({
  initial,
  hasMore: initialHasMore,
  moreHref,
}: {
  initial: WallItem[];
  hasMore: boolean;
  /** On Home: instead of loading older pieces here, link to this page (the whole Scrapbook). */
  moreHref?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [items, setItems] = useState(initial);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.floor(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The first piece of each post carries the date and place tag.
  const taggedIds = useMemo(() => {
    const seen = new Set<string>();
    const out = new Set<string>();
    for (const it of items) {
      if (!seen.has(it.postId)) {
        seen.add(it.postId);
        out.add(it.id);
      }
    }
    return out;
  }, [items]);

  // One photo, video or note per post carries the reaction badge (the first, never a caption).
  const badgedIds = useMemo(() => {
    const seen = new Set<string>();
    const out = new Set<string>();
    for (const it of items) {
      if (it.kind !== "caption" && !seen.has(it.postId)) {
        seen.add(it.postId);
        out.add(it.id);
      }
    }
    return out;
  }, [items]);

  // Photo frames take their shadow colour in turn (coral, teal, palm), in wall order.
  const accentOf = useMemo(() => {
    const out = new Map<string, number>();
    let n = 0;
    for (const it of items) if (it.kind === "photo" || it.kind === "video") out.set(it.id, n++ % 3);
    return out;
  }, [items]);

  const layout = useMemo(() => {
    if (width <= 0) return null;
    const inputs: LayoutInput[] = items.map((it) => ({
      id: it.id,
      kind: it.kind,
      size: it.size,
      tilt: it.tilt,
      text: it.text,
      aspect: it.aspect,
      tagged: taggedIds.has(it.id),
    }));
    return layoutWall(inputs, width);
  }, [items, width, taggedIds]);

  function showOlder() {
    startTransition(async () => {
      const res = await loadWall(items.length);
      if (!res.ok) return void toast.error(res.error);
      const have = new Set(items.map((i) => i.id));
      setItems((prev) => [...prev, ...res.data.items.filter((i) => !have.has(i.id))]);
      setHasMore(res.data.hasMore);
    });
  }

  if (items.length === 0) {
    return (
      <div className="flex justify-center py-10">
        <Link
          href="/posts/new"
          className="wall-note-shadow block max-w-60 bg-sun px-4 py-6 text-center text-[0.9375rem] font-medium leading-snug text-ink no-underline"
          style={{ transform: "rotate(-2deg)" }}
        >
          No adventures yet. Add the first one.
        </Link>
      </div>
    );
  }

  const byId = new Map(items.map((i) => [i.id, i]));
  return (
    <div>
      <div ref={box} className="relative w-full" style={{ height: layout?.height ?? 320 }}>
        {layout?.items.map((at) => {
          const item = byId.get(at.id);
          return item ? <WallPiece key={at.id} item={item} at={at} tagged={taggedIds.has(at.id)} badged={badgedIds.has(at.id)} accent={accentOf.get(at.id) ?? 0} /> : null;
        })}
      </div>
      {moreHref && (
        <div className="flex justify-center pt-6">
          <Link
            href={moreHref}
            className="inline-flex h-12 items-center rounded-full border border-ink bg-transparent px-6 text-[0.9375rem] font-semibold text-ink no-underline transition-colors duration-150 hover:bg-ink/5 hover:text-ink"
          >
            See the whole scrapbook →
          </Link>
        </div>
      )}
      {!moreHref && hasMore && (
        <div className="flex justify-center pt-6">
          <button
            type="button"
            onClick={showOlder}
            disabled={pending}
            className="inline-flex h-12 items-center rounded-full border border-ink bg-transparent px-6 text-[0.9375rem] font-semibold text-ink transition-colors duration-150 hover:bg-ink/5 disabled:opacity-60"
          >
            {pending ? "Loading…" : "Show older"}
          </button>
        </div>
      )}
    </div>
  );
}
