import { HomeStep } from "@/components/onboarding/HomeStep";
import { requireJoined } from "@/lib/auth";
import { getGroup, getHomes, getMembers } from "@/lib/data";

export default async function HomePinPage() {
  const { userId, profile } = await requireJoined("/welcome/home");
  const [group, homes, members] = await Promise.all([getGroup(), getHomes(), getMembers()]);
  const mine = homes.find((h) => h.user_id === userId) ?? null;
  const me = members.find((m) => m.id === userId);
  return (
    <HomeStep
      groupName={group.name}
      center={{ lat: group.center_lat, lng: group.center_lng }}
      zoom={group.default_zoom}
      initial={mine ? { label: mine.label, lat: mine.lat, lng: mine.lng } : null}
      marker={{ name: profile.display_name, color: profile.color, photoUrl: me?.avatarUrl ?? null }}
    />
  );
}
