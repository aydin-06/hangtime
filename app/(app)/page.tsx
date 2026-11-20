import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Sparkles, Sunset } from "lucide-react";
import { ComingUp, buildComingUp } from "@/components/home/ComingUp";
import { HomeTripCard } from "@/components/home/HomeTripCard";
import { PosterHeader } from "@/components/home/PosterHeader";
import { InstallCard } from "@/components/pwa/InstallCard";
import { SuggestionForm } from "@/components/suggestions/SuggestionForm";
import { Button } from "@/components/ui/button";
import { WaveMark } from "@/components/ui/WaveMark";
import { Wall } from "@/components/wall/Wall";
import { requireMember } from "@/lib/auth";
import { countNewSuggestions, getAvailabilityData, getGroup, getMembers, getPlaces, getPlans, getTripSummaries } from "@/lib/data";
import { datePillText, friendsFreeTonight, greetingFor, tonightLine } from "@/lib/home-header";
import { publicEnv } from "@/lib/env";
import { firstName } from "@/lib/scrapbook";
import { sunsetToday } from "@/lib/sun";
import { addDaysKey, ptDateKey, ptToDate } from "@/lib/time";
import { tripStatus } from "@/lib/trips";
import { getWallPage } from "@/lib/wall/data";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const { profile, userId } = await requireMember("/");
  const now = new Date();
  const todayKey = ptDateKey(now);
  const [group, plans, places, members, trips, wall, availability, newSuggestions] = await Promise.all([
    getGroup(),
    getPlans(),
    getPlaces(),
    getMembers(),
    getTripSummaries(now),
    getWallPage(0),
    // Tonight only: five o'clock to midnight, Pacific.
    getAvailabilityData(ptToDate(todayKey, 17 * 60), ptToDate(addDaysKey(todayKey, 1), 0)),
    profile.is_admin ? countNewSuggestions() : Promise.resolve(0),
  ]);
  const cards = buildComingUp(plans, { places, members }, now, userId);
  const me = members.find((m) => m.id === userId);
  const nextTrip = trips.filter((t) => !t.trip.archived_at && tripStatus(t.trip, now) !== "past").sort((a, b) => a.trip.start_date.localeCompare(b.trip.start_date))[0];
  const daysAway = nextTrip ? Math.round((ptToDate(nextTrip.trip.start_date, 0).getTime() - ptToDate(todayKey, 0).getTime()) / 86_400_000) : 0;
  const line = tonightLine(friendsFreeTonight(availability, userId, now), sunsetToday(now, group.center_lat, group.center_lng), now);

  return (
    <div className="space-y-5 lg:space-y-6">
      <PosterHeader
        appName={publicEnv.appName}
        me={{ name: profile.display_name, color: profile.color, avatarUrl: me?.avatarUrl ?? null }}
        newSuggestions={newSuggestions}
        greeting={greetingFor(now)}
        firstName={firstName(profile.display_name)}
        datePill={datePillText(now)}
      />

      {/* The line under the poster */}
      <p className="flex items-center gap-2.5 text-[0.9375rem] font-bold">
        <span aria-hidden className="flex size-[34px] shrink-0 items-center justify-center rounded-full border-2 border-ink bg-sun">
          <Sunset className="size-[18px]" />
        </span>
        {line}
      </p>

      {/* Main buttons */}
      <div className="flex gap-2.5">
        <Button asChild size="lg" className="h-[54px] flex-1 text-[1.0625rem]">
          <Link href="/scheduler">
            <Sparkles aria-hidden className="size-5" /> Find a hangtime
          </Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="h-[54px] px-[18px] text-base">
          <Link href="/ask">Ask</Link>
        </Button>
      </div>

      <InstallCard />

      <ComingUp cards={cards} />

      {nextTrip && <HomeTripCard s={nextTrip} daysAway={daysAway} now={now} />}

      {/* The wall: outlined polaroids on sand, edge to edge on phones */}
      <section aria-labelledby="wall-title" className="-mx-5 bg-sand px-5 pb-10 pt-5 lg:mx-0 lg:rounded-[14px] lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-muted-foreground">{group.name}</p>
            <h2 id="wall-title" className="section-label mt-1">
              Lately <WaveMark />
            </h2>
          </div>
          <div className="flex gap-2">
            <Button asChild size="sm" className="rounded-full">
              <Link href="/posts/new">
                <Plus aria-hidden /> Add
              </Link>
            </Button>
            {profile.is_admin && (
              <Button asChild variant="outline" size="sm">
                <Link href="/wall/edit">Arrange</Link>
              </Button>
            )}
          </div>
        </div>
        <Wall initial={wall.items} hasMore={wall.hasMore} moreHref="/scrapbook" />
      </section>

      <SuggestionForm />
    </div>
  );
}
