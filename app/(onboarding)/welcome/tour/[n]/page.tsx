import { notFound } from "next/navigation";
import { TourCard } from "@/components/onboarding/TourCard";
import { requireJoined } from "@/lib/auth";
import { isTourCard } from "@/lib/onboarding";

export default async function TourPage({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  if (!isTourCard(n)) notFound();
  await requireJoined(`/welcome/tour/${n}`);
  return <TourCard n={Number(n) as 1 | 2 | 3} />;
}
