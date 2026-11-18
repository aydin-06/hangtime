"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CalendarPen } from "@/components/ui/calendar-pen";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { HomePin, type HomeLite } from "@/components/settings/HomePin";
import { ProfilePhoto } from "@/components/settings/ProfilePhoto";
import { signOut } from "@/lib/actions/auth";
import { setShareDetails, updateDisplayName } from "@/lib/actions/profile";

export function SettingsForm({
  userId,
  color,
  avatarUrl,
  initialName,
  initialShare,
  initialHome,
  mapCenter,
  mapZoom,
  children,
}: {
  userId: string;
  color: string;
  avatarUrl: string | null;
  initialName: string;
  initialShare: boolean;
  initialHome: HomeLite;
  mapCenter: { lat: number; lng: number };
  mapZoom: number;
  /** Rendered between the home pin and Sign out (the "Your suggestions" section). */
  children?: React.ReactNode;
}) {
  const [name, setName] = useState(initialName);
  const [savedName, setSavedName] = useState(initialName);
  const [share, setShare] = useState(initialShare);
  const [home, setHomeState] = useState<HomeLite>(initialHome);
  const [pending, startTransition] = useTransition();

  function saveName(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateDisplayName(name);
      if (!res.ok) return void toast.error(res.error);
      setSavedName(name.trim());
      toast.success("Name updated");
    });
  }

  async function toggleShare(next: boolean) {
    setShare(next);
    const res = await setShareDetails(next);
    if (!res.ok) {
      setShare(!next);
      toast.error(res.error);
    }
  }

  return (
    <div className="space-y-6">
      <section className="card-surface space-y-4 p-5" aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="text-xl">
          Profile
        </h2>
        <ProfilePhoto userId={userId} name={savedName} color={color} avatarUrl={avatarUrl} />
        <form onSubmit={saveName} className="space-y-2">
          <Label htmlFor="display-name">Display name</Label>
          <div className="flex gap-2">
            <Input
              id="display-name"
              value={name}
              maxLength={30}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit" disabled={pending || !name.trim() || name.trim() === savedName}>
              Save
            </Button>
          </div>
        </form>
        <div className="flex items-start justify-between gap-4 rounded-xl bg-sand p-4">
          <div>
            <Label htmlFor="share-settings" className="text-base font-semibold">
              Show what I&apos;m busy with
            </Label>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Friends see only &lsquo;busy&rsquo; unless you turn this on.
            </p>
          </div>
          <Switch id="share-settings" checked={share} onCheckedChange={toggleShare} />
        </div>
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link href="/schedule/me">
            <CalendarPen /> Update my schedule
          </Link>
        </Button>
      </section>

      <HomePin home={home} onChange={setHomeState} center={mapCenter} zoom={mapZoom} marker={{ name: savedName, color, photoUrl: avatarUrl }} />

      {children}

      <form action={signOut}>
        <Button type="submit" variant="outline" className="w-full sm:w-auto">
          <LogOut /> Sign out
        </Button>
      </form>
    </div>
  );
}
