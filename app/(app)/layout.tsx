import { after } from "next/server";
import { AppShell } from "@/components/shell/AppShell";
import { requireMember } from "@/lib/auth";
import { countNewSuggestions, getMembers, getTripsMenu } from "@/lib/data";
import { canPlanTrips } from "@/lib/roles";
import { calendarConfigured, syncDueFeeds } from "@/lib/calendar/sync";
import { publicEnv } from "@/lib/env";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Defence in depth: the proxy already gates these routes.
  const { profile } = await requireMember();
  const planner = canPlanTrips(profile);
  const [trips, members, newSuggestions] = await Promise.all([
    getTripsMenu(planner),
    getMembers(),
    profile.is_admin ? countNewSuggestions() : Promise.resolve(0),
  ]);
  const avatarUrl = members.find((m) => m.id === profile.id)?.avatarUrl ?? null;

  // Keep connected calendars fresh without anyone doing anything: when a member
  // opens the app, refresh links nobody has tried in the last 30 minutes. This
  // runs after the page is sent, so it never slows anyone down.
  if (calendarConfigured()) {
    after(async () => {
      try {
        await syncDueFeeds({ limit: 10, minAgeMinutes: 30 });
      } catch {
        /* best effort: the daily cron and the Refresh button are the fallbacks */
      }
    });
  }

  return (
    <AppShell
      appName={publicEnv.appName}
      me={{ name: profile.display_name, color: profile.color, avatarUrl }}
      isTripPlanner={planner}
      newSuggestions={newSuggestions}
      trips={trips}
    >
      {children}
    </AppShell>
  );
}
