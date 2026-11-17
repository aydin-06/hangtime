import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Lightbulb } from "lucide-react";
import { AdminPanel } from "@/components/settings/AdminPanel";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { requireMember } from "@/lib/auth";
import { MySuggestions } from "@/components/suggestions/MySuggestions";
import { countNewSuggestions, getGroup, getHomes, getInviteCode, getMediaUsage, getMembers, getMySuggestions } from "@/lib/data";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { userId, profile } = await requireMember("/settings");
  const [group, homes, members, inviteCode, storageBytes, newSuggestions, mySuggestions] = await Promise.all([
    getGroup(),
    getHomes(),
    getMembers(),
    profile.is_admin ? getInviteCode() : Promise.resolve(null),
    profile.is_admin ? getMediaUsage() : Promise.resolve(0),
    profile.is_admin ? countNewSuggestions() : Promise.resolve(0),
    getMySuggestions(userId),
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
      >
        <section id="suggestions" aria-labelledby="suggestions-heading" className="scroll-mt-4 space-y-3">
          <h2 id="suggestions-heading" className="text-xl">
            Your suggestions
          </h2>
          <MySuggestions items={mySuggestions} />
        </section>
      </SettingsForm>
      {profile.is_admin && (
        <Link href="/settings/suggestions" className="card-surface flex items-center justify-between gap-3 p-5 no-underline">
          <span className="flex items-center gap-3">
            <Lightbulb className="size-5 text-cypress" aria-hidden />
            <span>
              <span className="block text-lg font-semibold">Suggestions inbox</span>
              <span className="block text-sm text-muted-foreground">
                {newSuggestions > 0 ? `${newSuggestions} new` : "Nothing new"}
              </span>
            </span>
          </span>
          <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
        </Link>
      )}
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
