import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TripView } from "@/components/trips/TripView";
import { requireMember } from "@/lib/auth";
import { PlanningMeetings } from "@/components/trips/PlanningMeetings";
import { TripCoverControls } from "@/components/trips/TripCoverControls";
import { CostsSection } from "@/components/trips/CostsSection";
import { signPaths } from "@/lib/signed-media";
import { getMembers, getPlaces, getPlans, getTripCosts, getTripDetail } from "@/lib/data";
import { ptDateKey } from "@/lib/time";
import { canPlanTrips } from "@/lib/roles";
import { tripStatus } from "@/lib/trips";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  await params;
  return { title: "Trip" }; // page metadata is public, so it stays generic
}

export default async function TripPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { userId, profile } = await requireMember(`/trips/${slug}`);
  const detail = await getTripDetail(slug, userId, canPlanTrips(profile));
  if (!detail) notFound();
  const [members, plans, places, costs] = await Promise.all([getMembers(), getPlans(), getPlaces(), getTripCosts(detail.trip.id, detail.trip.currency)]);
  const planner = canPlanTrips(profile);
  const past = tripStatus(detail.trip) === "past";
  const cover = detail.trip.cover_path;
  const signed = cover ? await signPaths([cover]) : {};
  return (
    <TripView
      detail={detail}
      members={members}
      userId={userId}
      planner={planner}
      coverUrl={cover ? (signed[cover] ?? null) : null}
      coverControls={<TripCoverControls tripId={detail.trip.id} hasCover={!!cover} />}
      costs={
        <CostsSection
          tripId={detail.trip.id}
          tripName={detail.trip.name}
          trip={{ start_date: detail.trip.start_date, end_date: detail.trip.end_date }}
          archived={!!detail.trip.archived_at}
          costs={costs}
          members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))}
          goingIds={members.filter((m) => !detail.optedOut.includes(m.id)).map((m) => m.id)}
          meId={userId}
          planner={planner}
          today={ptDateKey(new Date())}
        />
      }
      planning={
        <PlanningMeetings
          trip={{ name: detail.trip.name, slug: detail.trip.slug }}
          plans={plans.filter((p) => p.trip_id === detail.trip.id)}
          places={places}
          members={members}
          meId={userId}
          canSchedule={!past || planner}
        />
      }
    />
  );
}
