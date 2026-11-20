import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ChevronLeft, MapPin, Mountain } from "lucide-react";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { MiniMap } from "@/components/plans/MiniMap";
import { NewPlaceCard } from "@/components/plans/NewPlaceCard";
import { PlanActions } from "@/components/plans/PlanActions";
import { StatusBadge } from "@/components/plans/PlanCard";
import { RsvpButtons } from "@/components/plans/RsvpButtons";
import { WhatsAppShare } from "@/components/plans/WhatsAppShare";
import { requireMember } from "@/lib/auth";
import { planColor } from "@/lib/colors";
import {
  getAvailabilityData,
  getGroup,
  getHomes,
  getMembers,
  getPlace,
  getPlaces,
  getPlan,
  getTrips,
} from "@/lib/data";
import { serializeAvailability } from "@/lib/availability-serial";
import { publicEnv } from "@/lib/env";
import { rankPlacesForPeople } from "@/lib/geo";
import { searchPlaces } from "@/lib/geocode";
import { needsPlacePrompt, withMiles } from "@/lib/plan-place";
import { planToFormInitial } from "@/lib/plans";
import { fmtRange } from "@/lib/time";
import { buildPlanMessage } from "@/lib/whatsapp";
import { tripStatus, upcomingTrips } from "@/lib/trips";
import type { RsvpResponse } from "@/lib/types";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

// Page metadata is public even though the page content is not, so it stays generic.
export function generateMetadata(): Metadata {
  return {
    title: `A plan on ${publicEnv.appName}`,
    description: "Open the link to see the plan and RSVP.",
    openGraph: {
      title: `A plan on ${publicEnv.appName}`,
      description: "Open the link to see the plan and RSVP.",
    },
  };
}

/**
 * The "Add {place} to the map?" card, for the plan's creator on a confirmed plan with a typed-in location. The
 * search runs here on the server, inside a Suspense boundary so the page never waits for it; if it fails or
 * finds nothing, nothing is shown.
 */
async function NewPlaceCardLoader({ planId, location, map }: { planId: string; location: string; map: { center: { lat: number; lng: number }; zoom: number } }) {
  let matches: ReturnType<typeof withMiles> = [];
  try {
    matches = withMiles(await searchPlaces(location, map.center), map.center);
  } catch {
    return null;
  }
  if (matches.length === 0) return null;
  return <NewPlaceCard planId={planId} location={location} matches={matches} map={map} />;
}

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { userId, profile } = await requireMember(`/plans/${id}`);
  const plan = await getPlan(id);
  if (!plan) notFound();

  const [members, homes, allTrips, mapGroup] = await Promise.all([getMembers(), getHomes(), getTrips(), getGroup()]);
  const trip = plan.trip_id ? (allTrips.find((t) => t.id === plan.trip_id) ?? null) : null;
  const place = plan.place_id ? await getPlace(plan.place_id) : null;
  // A plan held at a member's home shows that pin's CURRENT position. If they have since removed
  // their pin there is nothing to show, so no mini-map.
  const homeOwner = plan.home_user_id ? members.find((m) => m.id === plan.home_user_id) : undefined;
  const homePin = plan.home_user_id ? (homes.find((h) => h.user_id === plan.home_user_id) ?? null) : null;

  const now = new Date();
  const starts = new Date(plan.starts_at);
  const ends = new Date(plan.ends_at);
  const over = ends <= now;
  const started = starts <= now;
  const cancelled = plan.status === "cancelled";
  const canRsvp = !started && !cancelled;
  const canManage = (plan.created_by === userId || profile.is_admin) && !over;

  const rsvpOf = (uid: string): RsvpResponse | null =>
    (plan.rsvps.find((r) => r.user_id === uid)?.response ?? null) as RsvpResponse | null;
  const group = (r: RsvpResponse | null) => members.filter((m) => rsvpOf(m.id) === r);
  const ins = group("in");
  const creator = members.find((m) => m.id === plan.created_by);

  const where = place?.name ?? plan.custom_location ?? "Location TBD";
  const walk = place
    ? rankPlacesForPeople(
        [place],
        ins.map((m) => homes.find((h) => h.user_id === m.id) ?? null),
      )[0]
    : null;

  const message = buildPlanMessage({
    id: plan.id,
    title: plan.title,
    startsAt: starts,
    endsAt: ends,
    where,
    tripName: trip?.name ?? null,
    inCount: ins.length,
    minIn: plan.min_in,
    siteUrl: publicEnv.siteUrl,
  });

  const editData = canManage
    ? await Promise.all([
        getPlaces(),
        getAvailabilityData(now, new Date(now.getTime() + 60 * 24 * 3600_000)),
      ])
    : null;

  // The "For a trip" choices: upcoming trips, plus this plan's own trip even if it has since ended.
  const tripChoices = [...upcomingTrips(allTrips, now), ...(trip && tripStatus(trip, now) === "past" ? [trip] : [])].map((t) => ({ id: t.id, name: t.name }));

  const groups: { label: string; list: typeof members; dim: boolean }[] = [
    { label: "In", list: group("in"), dim: false },
    { label: "Maybe", list: group("maybe"), dim: false },
    { label: "Out", list: group("out"), dim: true },
    { label: "No reply", list: group(null), dim: true },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      {/* Map banner */}
      <div className="relative -mx-5 h-[150px] overflow-hidden border-b-2 border-ink bg-sand lg:mx-0 lg:rounded-[14px] lg:border-2 lg:shadow-[0_3px_0_var(--line)]">
        {place ? (
          <MiniMap lat={place.lat} lng={place.lng} category={place.category} name={place.name} />
        ) : homePin ? (
          <MiniMap
            lat={homePin.lat}
            lng={homePin.lng}
            category="other"
            name={plan.custom_location ?? "Home"}
            home={homeOwner ? { name: homeOwner.display_name, color: homeOwner.color, photoUrl: homeOwner.avatarUrl } : undefined}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <MapPin className="size-8" aria-hidden />
          </div>
        )}
        <Link
          href="/scheduler"
          aria-label="Back to the overview"
          className="absolute left-3 top-3 z-10 flex size-11 items-center justify-center rounded-full border-2 border-ink bg-surface text-ink"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </Link>
      </div>

      <div className="space-y-4 pt-5">
        <header className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={plan.status} />
            <span className="text-[0.8125rem] text-muted-foreground">
              {over
                ? "This plan has passed"
                : `Proposed by ${creator?.display_name ?? "a friend"}${plan.created_via === "bot" ? `, with ${publicEnv.appName}` : ""}`}
            </span>
          </div>
          <h1 className={cn("page-title flex items-start gap-2.5 leading-[1.15]", cancelled && "line-through decoration-2")}>
            <span aria-hidden className="mt-[0.6em] size-2.5 shrink-0 rounded-full" style={{ background: planColor(plan.color).solid }} />
            <span>{plan.title}</span>
          </h1>
          <p className="text-[0.95rem] font-medium">{fmtRange(starts, ends)}</p>
          <p className="text-sm text-muted-foreground">
            {place ? (
              <Link href={`/map?place=${place.id}`} className="font-semibold text-link underline underline-offset-4">
                {where}
              </Link>
            ) : (
              where
            )}
            {walk && walk.counted > 0 && ` · about ${walk.avgWalk} min average walk`}
          </p>
          {trip && (
            <Link
              href={`/trips/${trip.slug}`}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-sand px-3 py-1 text-xs font-semibold text-ink no-underline transition-colors duration-150 hover:bg-sand/70"
            >
              <Mountain className="size-3.5" aria-hidden /> For {trip.name}
            </Link>
          )}
          {place && (
            <Link
              href={`/map?place=${place.id}`}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-link underline-offset-4 hover:underline"
            >
              Open on map
            </Link>
          )}
        </header>

        {needsPlacePrompt(plan, userId) && plan.custom_location && (
          <Suspense fallback={null}>
            <NewPlaceCardLoader
              planId={plan.id}
              location={plan.custom_location.trim()}
              map={{ center: { lat: mapGroup.center_lat, lng: mapGroup.center_lng }, zoom: mapGroup.default_zoom }}
            />
          </Suspense>
        )}

        {plan.description && <p className="text-[0.95rem] leading-relaxed">{plan.description}</p>}

        {!cancelled && !over && (
          <section aria-label="Your RSVP">
            {canRsvp ? (
              <RsvpButtons planId={plan.id} initial={rsvpOf(userId)} />
            ) : (
              <p className="rounded-2xl bg-sand px-4 py-3 text-sm text-muted-foreground">
                This plan already started, so RSVPs are closed.
              </p>
            )}
          </section>
        )}

        <section
          aria-label="Who is coming"
          className="space-y-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] px-4 py-3.5"
        >
          {groups.map(({ label, list, dim }) => (
            <div key={label} className="flex items-center gap-3">
              <h2 className="w-[92px] shrink-0 font-sans text-[0.8125rem] font-semibold text-muted-foreground">
                {label} · {list.length}
              </h2>
              {list.length === 0 ? (
                <span className="text-sm text-muted-foreground">Nobody yet</span>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {list.map((m) => (
                    <li key={m.id} className={cn(dim && "opacity-45")}>
                      <MemberAvatar name={m.display_name} color={m.color} size={30} src={m.avatarUrl} />
                      <span className="sr-only">{m.display_name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            {ins.length} in · need {plan.min_in}
            {plan.status === "confirmed" && " · it's on"}
          </p>
        </section>

        {!cancelled && !over && <WhatsAppShare message={message} />}

        {over && !cancelled && (
          <Link
            href={`/posts/new?plan=${plan.id}`}
            className={buttonVariants({ size: "lg", className: "w-full text-base text-white no-underline hover:text-white" })}
          >
            Post about this
          </Link>
        )}

        {canManage && editData && (
          <PlanActions
            planId={plan.id}
            title={plan.title}
            cancelled={cancelled}
            initial={planToFormInitial(plan)}
            places={editData[0]}
            homes={homes}
            availability={serializeAvailability(editData[1])}
            members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))}
            meId={userId}
            trips={tripChoices}
            map={{ center: { lat: mapGroup.center_lat, lng: mapGroup.center_lng }, zoom: mapGroup.default_zoom }}
          />
        )}
      </div>
    </div>
  );
}
