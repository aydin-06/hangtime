import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TripView } from "@/components/trips/TripView";
import { requireMember } from "@/lib/auth";
import { PlanningMeetings } from "@/components/trips/PlanningMeetings";
import { getMembers, getPlaces, getPlans, getTripDetail } from "@/lib/data";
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
  const [members, plans, places] = await Promise.all([getMembers(), getPlans(), getPlaces()]);
  const planner = canPlanTrips(profile);
  const past = tripStatus(detail.trip) === "past";
  return (
    <TripView
      detail={detail}
      members={members}
      userId={userId}
      planner={planner}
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
