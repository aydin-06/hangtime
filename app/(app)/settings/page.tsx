import type { Metadata } from "next";
import { AdminPanel } from "@/components/settings/AdminPanel";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { requireMember } from "@/lib/auth";
import { getGroup, getHomes, getInviteCode, getMediaUsage, getMembers } from "@/lib/data";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { userId, profile } = await requireMember("/settings");
  const [group, homes, members, inviteCode, storageBytes] = await Promise.all([
    getGroup(),
    getHomes(),
    getMembers(),
    profile.is_admin ? getInviteCode() : Promise.resolve(null),
    profile.is_admin ? getMediaUsage() : Promise.resolve(0),
  ]);
  const myHome = homes.find((h) => h.user_id === userId) ?? null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="page-title">Settings</h1>
      <SettingsForm
        userId={userId}
        color={profile.color}
        avatarUrl={members.find((m) => m.id === userId)?.avatarUrl ?? null}
        initialName={profile.display_name}
        initialShare={profile.share_details}
        initialHome={myHome ? { label: myHome.label, lat: myHome.lat, lng: myHome.lng } : null}
        mapCenter={{ lat: group.center_lat, lng: group.center_lng }}
        mapZoom={group.default_zoom}
      />
      {profile.is_admin && (
        <AdminPanel
          initialCode={inviteCode}
          groupName={group.name}
          storageBytes={storageBytes}
          meId={userId}
          members={members.map((m) => ({
            id: m.id,
            name: m.display_name,
            color: m.color,
            avatarUrl: m.avatarUrl,
            isAdmin: m.is_admin,
            isTripPlanner: m.is_trip_planner,
          }))}
        />
      )}
    </div>
  );
}
