import { NameStep } from "@/components/onboarding/NameStep";
import { requireJoined } from "@/lib/auth";

export default async function NamePage() {
  const { profile } = await requireJoined("/welcome/name");
  return <NameStep initial={profile.display_name} />;
}
