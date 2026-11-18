import type { Metadata } from "next";
import { WelcomeShell } from "@/components/onboarding/WelcomeShell";
import { requireJoined } from "@/lib/auth";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Welcome" };

// No app shell and no tab bar here: a single phone-width column on any screen. It uses requireJoined, not
// requireMember, so a new member who hasn't finished can be here without being sent back to the start.
export default async function WelcomeLayout({ children }: { children: React.ReactNode }) {
  await requireJoined("/welcome");
  return <WelcomeShell appName={publicEnv.appName}>{children}</WelcomeShell>;
}
