import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TripView } from "@/components/trips/TripView";
import { requireMember } from "@/lib/auth";
import { getMembers, getTripDetail } from "@/lib/data";
import { canPlanTrips } from "@/lib/roles";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  await params;
  return { title: "Trip" }; // page metadata is public, so it stays generic
}

export default async function TripPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { userId, profile } = await requireMember(`/trips/${slug}`);
  const detail = await getTripDetail(slug, userId, canPlanTrips(profile));
  if (!detail) notFound();
  const members = await getMembers();
  return <TripView detail={detail} members={members} userId={userId} planner={canPlanTrips(profile)} />;
}
