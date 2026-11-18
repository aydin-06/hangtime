import type { Metadata } from "next";
import { CampusMapClient } from "@/components/map/MapLoader";
import { requireMember } from "@/lib/auth";
import { getGroup, getHomes, getMembers, getPlaceRanks, getPlaces } from "@/lib/data";

export const metadata: Metadata = { title: "Map" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function MapPage({ searchParams }: { searchParams: SearchParams }) {
  const { userId, profile } = await requireMember("/map");
  const sp = await searchParams;
  const [group, places, homes, members, ranks] = await Promise.all([
    getGroup(),
    getPlaces(),
    getHomes(),
    getMembers(),
    getPlaceRanks(),
  ]);
  const focus = Array.isArray(sp.place) ? sp.place[0] : sp.place;

  return (
    <CampusMapClient
      center={{ lat: group.center_lat, lng: group.center_lng }}
      zoom={group.default_zoom}
      initialPlaces={places}
      ranks={ranks}
      homes={homes}
      members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))}
      meId={userId}
      isAdmin={profile.is_admin}
      focusPlaceId={focus}
    />
  );
}
