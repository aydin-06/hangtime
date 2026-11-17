"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { PostGallery } from "@/components/posts/PostGallery";
import { loadScrapbook } from "@/lib/actions/scrapbook";
import { appendUnique, entryTag, groupByMonth } from "@/lib/scrapbook";
import type { ScrapbookEntry } from "@/lib/scrapbook-data";

export type FeedMember = { id: string; name: string; color: string; avatarUrl?: string | null };

function Entry({ e, members }: { e: ScrapbookEntry; members: Map<string, FeedMember> }) {
  const author = members.get(e.createdBy);
  const there = e.people.map((id) => members.get(id)).filter((m): m is FeedMember => !!m);
  return (
    <article className="border-b border-line py-10 first:pt-4">
      <p className="text-xs font-semibold tracking-[0.06em] text-terracotta-deep">{entryTag(e.happenedOn, e.location)}</p>
      <h3 className="mt-1 font-display text-[24px] leading-tight">{e.title}</h3>

      {there.length > 0 && (
        <ul aria-label="Who was there" className="mt-3 flex flex-wrap gap-1.5">
          {there.map((m) => (
            <li key={m.id}>
              <MemberAvatar name={m.name} color={m.color} size={28} src={m.avatarUrl} />
              <span className="sr-only">{m.name}</span>
            </li>
          ))}
        </ul>
      )}

      {e.media.length > 0 && (
        <div className="mt-4">
          <PostGallery title={e.title} items={e.media} />
        </div>
      )}

      {e.body && <p className="mt-4 whitespace-pre-wrap text-[1.0625rem] leading-relaxed">{e.body}</p>}

      <footer className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        {author && <span>Posted by {author.name}</span>}
        {e.trip && (
          <Link
            href={`/scrapbook?trip=${e.trip.slug}`}
            className="inline-flex min-h-8 items-center rounded-full bg-sand px-2.5 text-xs font-semibold text-ink no-underline hover:bg-sand/70 hover:text-ink"
          >
            {e.trip.name}
          </Link>
        )}
        <Link href={`/posts/${e.id}`} className="inline-flex min-h-11 items-center font-semibold text-cypress underline-offset-4 hover:underline">
          Open
        </Link>
      </footer>
    </article>
  );
}

/**
 * Every adventure in one long scroll, under month headings (the current heading sticks on phones). Ten
 * at a time: the next ten load by themselves when the reader nears the end, and "Show older" is there if
 * that doesn't happen.
 */
export function ScrapbookFeed({
  initial,
  initialNext,
  tripSlug,
  members,
}: {
  initial: ScrapbookEntry[];
  initialNext: string | null;
  tripSlug: string | null;
  members: FeedMember[];
}) {
  const [entries, setEntries] = useState(initial);
  const [next, setNext] = useState(initialNext);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const byId = new Map(members.map((m) => [m.id, m]));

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
      {groupByMonth(entries).map((g) => (
        <section key={g.key} aria-label={g.label}>
          <h2 className="z-10 bg-paper py-2.5 font-display text-xl text-ink max-lg:sticky max-lg:top-0 max-lg:-mx-5 max-lg:px-5">{g.label}</h2>
          {g.entries.map((e) => (
            <Entry key={e.id} e={e} members={byId} />
          ))}
        </section>
      ))}

      {next && (
        <div ref={sentinel} className="flex flex-col items-center gap-2 py-8">
          {error && <p className="text-sm text-danger">{error}</p>}
          <button
            type="button"
            onClick={() => void more()}
            disabled={loading}
            className="inline-flex h-12 items-center rounded-full border border-ink bg-transparent px-6 text-[0.9375rem] font-semibold text-ink transition-colors duration-150 hover:bg-ink/5 disabled:opacity-60"
          >
            {loading ? "Loading…" : "Show older"}
          </button>
        </div>
      )}
    </div>
  );
}
