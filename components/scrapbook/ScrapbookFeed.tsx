"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PostCluster } from "@/components/scrapbook/PostCluster";
import { Tape } from "@/components/scrapbook/pieces";
import { loadScrapbook } from "@/lib/actions/scrapbook";
import { appendUnique, firstName, groupByMonth, monthHeading } from "@/lib/scrapbook";
import type { ScrapbookEntry } from "@/lib/scrapbook-data";

export type FeedMember = { id: string; name: string; color: string; avatarUrl?: string | null };

/** A month's name in handwriting, taped on, tilting one way and then the other down the page. */
function MonthHeading({ text, flip }: { text: string; flip: boolean }) {
  return (
    <h2 className="relative mb-5 mt-8 flex items-center gap-3">
      <span className="scrap-hand inline-block text-[44px] leading-none text-cypress" style={{ transform: `rotate(${flip ? 3 : -3}deg)` }}>
        {text}
      </span>
      <Tape className="relative h-[22px] w-[70px] shrink-0" deg={flip ? -8 : 8} />
    </h2>
  );
}

/**
 * Every adventure in one long scroll, as collage clusters under handwritten month headings. Ten
 * at a time: the next ten load by themselves when the reader nears the end, and "Show older" is there if
 * that doesn't happen.
 */
export function ScrapbookFeed({
  initial,
  initialNext,
  tripSlug,
  members,
  meId,
}: {
  initial: ScrapbookEntry[];
  initialNext: string | null;
  tripSlug: string | null;
  members: FeedMember[];
  meId: string;
}) {
  const [entries, setEntries] = useState(initial);
  const [next, setNext] = useState(initialNext);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const names = new Map(members.map((m) => [m.id, firstName(m.name)]));
  const now = new Date();
  const groups = groupByMonth(entries);

  const more = useCallback(async () => {
    if (!next || busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await loadScrapbook(next, tripSlug);
      if (!res.ok) return void setError("Couldn't load more. Try again.");
      setEntries((prev) => appendUnique(prev, res.data.entries));
      setNext(res.data.next);
    } catch {
      setError("Couldn't load more. Try again.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [next, tripSlug]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !next || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((hits) => hits.some((h) => h.isIntersecting) && void more(), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [more, next]);

  return (
    <div>
      {groups.map((g, gi) => {
        const start = groups.slice(0, gi).reduce((n, x) => n + x.entries.length, 0);
        return (
          <section key={g.key} aria-label={g.label}>
            <MonthHeading text={monthHeading(g.key, now)} flip={gi % 2 === 1} />
            <div className="space-y-10">
              {g.entries.map((e, i) => (
                <PostCluster key={e.id} entry={e} index={start + i} memberCount={members.length} signedBy={names.get(e.createdBy) || null} members={members} meId={meId} />
              ))}
            </div>
          </section>
        );
      })}

      {next && (
        <div ref={sentinel} className="flex flex-col items-center gap-2 py-8">
          {error && <p className="text-sm text-danger">{error}</p>}
          <button
            type="button"
            onClick={() => void more()}
            disabled={loading}
            className="scrap-hand inline-flex min-h-11 items-center px-4 text-[24px] leading-none text-muted-foreground underline-offset-4 hover:text-ink hover:underline disabled:opacity-60"
          >
            {loading ? "Loading…" : "Keep scrolling for older adventures"}
          </button>
        </div>
      )}
    </div>
  );
}
