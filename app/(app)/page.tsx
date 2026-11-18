import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { ComingUp, buildComingUp } from "@/components/home/ComingUp";
import { SuggestionForm } from "@/components/suggestions/SuggestionForm";
import { Wall } from "@/components/wall/Wall";
import { requireMember } from "@/lib/auth";
import { getGroup, getPlans, getTrips } from "@/lib/data";
import { SCHEDULER_NAME } from "@/lib/names";
import { getWallPage } from "@/lib/wall/data";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const { profile, userId } = await requireMember("/");
  const [group, plans, trips, wall] = await Promise.all([getGroup(), getPlans(), getTrips(), getWallPage(0)]);
  const cards = buildComingUp(plans, trips, new Date(), userId);

  return (
    <div className="space-y-5 lg:space-y-6">
      <h1 className="sr-only">Home</h1>

      <ComingUp cards={cards} />

      {/* Scheduler button, from concept A */}
      <Link
        href="/scheduler"
        className="flex h-14 items-center justify-between rounded-full bg-cypress pl-5 pr-2 text-white no-underline transition-colors duration-150 hover:bg-cypress/90 hover:text-white"
      >
        <span className="flex flex-col">
          <span className="font-display text-lg leading-[1.1]">{SCHEDULER_NAME}</span>
          <span className="text-xs text-[#D5E0D2]">Update your schedule, make a plan</span>
        </span>
        <span aria-hidden className="flex size-10 items-center justify-center rounded-full bg-paper text-cypress">
          <ArrowRight className="size-5" />
        </span>
      </Link>

      {/* Collage wall, from concept C: sand, edge to edge on phones */}
      <section aria-labelledby="wall-title" className="-mx-5 bg-sand px-5 pb-10 pt-5 lg:mx-0 lg:rounded-3xl lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{group.name}</p>
            <h2 id="wall-title" className="font-display text-[1.75rem] leading-tight text-ink">
              Scrapbook highlights
            </h2>
          </div>
          <div className="flex gap-2">
            <Link
              href="/posts/new"
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-[0.9375rem] font-semibold text-white no-underline transition-opacity duration-150 hover:text-white hover:opacity-90"
            >
              <Plus className="size-4" aria-hidden /> Add
            </Link>
            {profile.is_admin && (
              <Link
                href="/wall/edit"
                className="inline-flex h-11 items-center rounded-full border border-ink px-5 text-[0.9375rem] font-semibold text-ink no-underline transition-colors duration-150 hover:bg-ink/5"
              >
                Arrange
              </Link>
            )}
          </div>
        </div>
        <Wall initial={wall.items} hasMore={wall.hasMore} moreHref="/scrapbook" />
      </section>

      <SuggestionForm />
    </div>
  );
}
