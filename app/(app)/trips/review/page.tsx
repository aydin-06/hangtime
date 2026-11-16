import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { ReviewCard } from "@/components/trips/ReviewCard";
import { requireMember } from "@/lib/auth";
import { getReviewQueue } from "@/lib/data";
import { canPlanTrips } from "@/lib/roles";
import { tripRange } from "@/lib/trips";

export const metadata: Metadata = { title: "Review edits" };

export default async function ReviewPage() {
  const { profile } = await requireMember("/trips/review");
  if (!canPlanTrips(profile)) redirect("/trips");

  const groups = await getReviewQueue();
  const total = groups.reduce((n, g) => n + g.entries.length, 0);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="page-title">Review edits</h1>
        <p className="text-sm text-muted-foreground">
          {total === 0 ? "Nothing is waiting." : `${total} suggestion${total === 1 ? "" : "s"} waiting, oldest first.`}
        </p>
      </div>

      {groups.map((g) => (
        <section key={g.trip.id} className="space-y-3" aria-labelledby={`trip-${g.trip.slug}`}>
          <h2 id={`trip-${g.trip.slug}`} className="font-display text-[1.375rem] leading-tight">
            <Link href={`/trips/${g.trip.slug}`} className="text-ink no-underline hover:underline">
              {g.trip.name}
            </Link>{" "}
            <span className="font-sans text-sm font-medium text-muted-foreground">{tripRange(g.trip)}</span>
          </h2>
          <ul className="space-y-3">
            {g.entries.map((e) => (
              <ReviewCard
                key={e.request.id}
                requestId={e.request.id}
                proposer={e.proposer}
                when={formatDistanceToNow(new Date(e.request.created_at), { addSuffix: true })}
                view={e.view}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
