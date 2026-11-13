import { AppShell } from "@/components/shell/AppShell";
import { requireMember } from "@/lib/auth";
import { publicEnv } from "@/lib/env";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Defence in depth: the proxy already gates these routes.
  const { profile } = await requireMember();
  return (
    <AppShell
      appName={publicEnv.appName}
      me={{ name: profile.display_name, color: profile.color }}
    >
      {children}
    </AppShell>
  );
}
