import type { Metadata } from "next";
import { PostForm, type PostFormInitial } from "@/components/posts/PostForm";
import { requireMember } from "@/lib/auth";
import { getMembers, getPlace, getPlaces, getPlan, getTrips } from "@/lib/data";
import { tripsForPicker } from "@/lib/trips";
import { ptDateKey, todayKey } from "@/lib/time";

// Claude calls can take a while
export const maxDuration = 60;

export const metadata: Metadata = { title: "New post" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NewPostPage({ searchParams }: { searchParams: SearchParams }) {
  const { userId } = await requireMember("/posts/new");
  const sp = await searchParams;
  const today = todayKey();
  const [members, places, allTrips] = await Promise.all([getMembers(), getPlaces(), getTrips()]);

  let initial: PostFormInitial = {
    title: "",
    body: "",
    happenedOn: today,
    locationText: "",
    placeId: null,
    planId: null,
    tripId: null,
    people: [userId],
  };

  // "Post about this" from a past plan: title, date, place and the people who were in.
  const planId = first(sp.plan);
  if (planId && UUID_RE.test(planId)) {
    const plan = await getPlan(planId);
    if (plan) {
      const place = plan.place_id ? await getPlace(plan.place_id) : null;
      const date = ptDateKey(new Date(plan.starts_at));
      initial = {
        ...initial,
        title: plan.title,
        happenedOn: date > today ? today : date,
        placeId: place?.id ?? null,
        locationText: place?.name ?? plan.custom_location ?? "",
        planId: plan.id,
        people: plan.rsvps.filter((r) => r.response === "in").map((r) => r.user_id),
      };
    }
  }

  // "Post about this trip" from a past trip: the trip's name and end date.
  const tripSlug = first(sp.trip);
  if (tripSlug) {
    const trip = allTrips.find((t) => t.slug === tripSlug);
    if (trip) {
      initial = {
        ...initial,
        title: trip.name,
        happenedOn: trip.end_date > today ? today : trip.end_date,
        locationText: trip.destination ?? "",
        tripId: trip.id, // the Trip select starts on this trip
      };
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="page-title">New post</h1>
      <PostForm
        mode="create"
        initial={initial}
        places={places.map((p) => ({ id: p.id, name: p.name }))}
        members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))}
        today={today}
        trips={tripsForPicker(allTrips).map((t) => ({ id: t.id, name: t.name }))}
      />
    </div>
  );
}
