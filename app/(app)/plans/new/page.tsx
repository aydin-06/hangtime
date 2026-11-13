import type { Metadata } from "next";
import { PlanForm } from "@/components/plans/PlanForm";
import { requireMember } from "@/lib/auth";
import { getAvailabilityData, getHomes, getMembers, getPlaces } from "@/lib/data";
import { serializeAvailability } from "@/lib/availability-serial";
import { initialFromParams } from "@/lib/plans";

export const metadata: Metadata = { title: "New plan" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function NewPlanPage({ searchParams }: { searchParams: SearchParams }) {
  await requireMember("/plans/new");
  const sp = await searchParams;
  const now = new Date();
  const [places, homes, members, availability] = await Promise.all([
    getPlaces(),
    getHomes(),
    getMembers(),
    getAvailabilityData(now, new Date(now.getTime() + 60 * 24 * 3600_000)),
  ]);

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="page-title">New plan</h1>
      <PlanForm
        mode={{ kind: "create" }}
        initial={initialFromParams(sp, places)}
        places={places}
        homes={homes}
        availability={serializeAvailability(availability)}
        members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color }))}
      />
    </div>
  );
}
