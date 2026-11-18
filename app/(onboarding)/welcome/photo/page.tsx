import { PhotoStep } from "@/components/onboarding/PhotoStep";
import { requireJoined } from "@/lib/auth";
import { getMembers } from "@/lib/data";

export default async function PhotoPage() {
  const { userId, profile } = await requireJoined("/welcome/photo");
  const me = (await getMembers()).find((m) => m.id === userId);
  return <PhotoStep userId={userId} name={profile.display_name} color={profile.color} avatarUrl={me?.avatarUrl ?? null} />;
}
