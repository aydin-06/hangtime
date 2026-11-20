import type { Metadata } from "next";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { ScrapbookFeed } from "@/components/scrapbook/ScrapbookFeed";
import { requireMember } from "@/lib/auth";
import { getMembers } from "@/lib/data";
import { adventureCount } from "@/lib/scrapbook";
import { countScrapbook, findTripBySlug, getScrapbookPage } from "@/lib/scrapbook-data";

export const metadata: Metadata = { title: "Scrapbook" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ScrapbookPage({ searchParams }: { searchParams: SearchParams }) {
  const { userId } = await requireMember("/scrapbook");
  const sp = await searchParams;
  const trip = await findTripBySlug(first(sp.trip)); // an unknown slug just shows everything
  const tripId = trip?.id ?? null;

  const [page, total, members] = await Promise.all([getScrapbookPage(null, tripId), countScrapbook(tripId), getMembers()]);

  return (
    <div className="mx-auto max-w-[720px]">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Scrapbook</h1>
          <p className="mt-1 text-sm text-muted-foreground">{adventureCount(total)}</p>
        </div>
        <Link
          href="/posts/new"
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-[0.9375rem] font-semibold text-white no-underline transition-opacity duration-150 hover:text-white hover:opacity-90"
        >
          <Plus className="size-4" aria-hidden /> Add
        </Link>
      </header>

      {trip && (
        <p className="mt-3">
          <Link
            href="/scrapbook"
            aria-label={`Remove the ${trip.name} filter`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-sand px-4 text-sm font-semibold text-ink no-underline hover:bg-sand/70 hover:text-ink"
          >
            {trip.name} <X className="size-4" aria-hidden />
          </Link>
        </p>
      )}

      {page.entries.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-sand px-6 py-10 text-center">
          <p className="font-display text-2xl">{trip ? "Nothing from this trip yet" : "No adventures yet"}</p>
          <Link
            href={trip ? `/posts/new?trip=${trip.slug}` : "/posts/new"}
            className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-[0.9375rem] font-semibold text-white no-underline hover:text-white hover:opacity-90"
          >
            <Plus className="size-4" aria-hidden /> {trip ? "Post about this trip" : "Add one"}
          </Link>
        </div>
      ) : (
        <div className="-mx-5 mt-4 overflow-x-clip bg-sand px-5 pb-12 pt-1 lg:mx-0 lg:rounded-3xl lg:px-8">
          <ScrapbookFeed
            key={trip?.slug ?? "all"}
            initial={page.entries}
            initialNext={page.next}
            tripSlug={trip?.slug ?? null}
            meId={userId}
            members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))}
          />
        </div>
      )}
    </div>
  );
}
