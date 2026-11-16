import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NewTripForm } from "@/components/trips/NewTripForm";
import { requireMember } from "@/lib/auth";
import { canPlanTrips } from "@/lib/roles";

export const metadata: Metadata = { title: "New trip" };

export default async function NewTripPage() {
  const { profile } = await requireMember("/trips/new");
  if (!canPlanTrips(profile)) redirect("/trips");
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="space-y-1">
        <h1 className="page-title">New trip</h1>
        <p className="text-sm text-muted-foreground">Everyone in the group is invited automatically and can opt out.</p>
      </div>
      <NewTripForm />
    </div>
  );
}
