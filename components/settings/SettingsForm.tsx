"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { Home as HomeIcon, LogOut, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CalendarPen } from "@/components/ui/calendar-pen";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { PickMapClient } from "@/components/map/MapLoader";
import { ProfilePhoto } from "@/components/settings/ProfilePhoto";
import { signOut } from "@/lib/actions/auth";
import { clearHome, setHome, setShareDetails, updateDisplayName } from "@/lib/actions/profile";

type HomeLite = { label: string; lat: number; lng: number } | null;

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

function HomePin({
  home,
  onChange,
  center,
  zoom,
  marker,
}: {
  home: HomeLite;
  onChange: (h: HomeLite) => void;
  center: { lat: number; lng: number };
  zoom: number;
  marker: { name: string; color: string; photoUrl: string | null };
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [label, setLabel] = useState("");
  const [pending, startTransition] = useTransition();

  function begin() {
    setPicked(null);
    setLabel(home?.label ?? "");
    setOpen(true);
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!picked) return;
    startTransition(async () => {
      const res = await setHome({ label, ...picked });
      if (!res.ok) return void toast.error(res.error);
      onChange({ label: label.trim(), ...picked });
      toast.success("Home pin saved");
      setOpen(false);
    });
  }

  function remove() {
    startTransition(async () => {
      const res = await clearHome();
      if (!res.ok) return void toast.error(res.error);
      onChange(null);
      toast.success("Home pin removed");
    });
  }

  return (
    <section className="card-surface space-y-3 p-5" aria-labelledby="home-heading">
      <h2 id="home-heading" className="text-xl">
        Home pin
      </h2>
      <p className="text-sm text-muted-foreground">
        Used to suggest places that are an easy walk for everyone. Friends see the building name on
        the map.
      </p>
      {home ? (
        <div className="flex items-center gap-3 rounded-xl bg-sand p-4">
          <HomeIcon className="size-5 text-cypress" aria-hidden />
          <span className="flex-1 font-medium">{home.label}</span>
        </div>
      ) : (
        <p className="rounded-xl bg-sand p-4 text-sm text-muted-foreground">No home pin yet.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={begin}>
          <MapPin /> {home ? "Move pin" : "Set my pin"}
        </Button>
        {home && (
          <Button type="button" variant="outline" onClick={remove} disabled={pending}>
            Remove
          </Button>
        )}
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="data-[side=bottom]:h-[88dvh] rounded-t-3xl border-line bg-surface lg:top-6 lg:data-[side=bottom]:bottom-6 lg:data-[side=bottom]:h-auto lg:mx-auto lg:w-[calc(100%-3rem)] lg:max-w-2xl lg:rounded-3xl lg:border"
        >
          <SheetHeader>
            <SheetTitle className="text-2xl">{picked ? "Name your building" : "Place your pin"}</SheetTitle>
            <SheetDescription>
              {picked
                ? "Building name only, for example 'Roble'. No room numbers."
                : "Pan the map so the crosshair sits on your building."}
            </SheetDescription>
          </SheetHeader>
          {!picked ? (
            <div className="min-h-0 flex-1 px-4 pb-4">
              <PickMapClient
                center={center}
                zoom={zoom}
                initial={home}
                homeMarker={marker}
                hint="Use the spot under the crosshair."
                onConfirm={setPicked}
                onCancel={() => setOpen(false)}
              />
            </div>
          ) : (
            <form onSubmit={save} className="space-y-4 px-4 pb-6">
              <div className="space-y-2">
                <Label htmlFor="home-label">Building</Label>
                <Input
                  id="home-label"
                  value={label}
                  maxLength={40}
                  placeholder="Roble"
                  onChange={(e) => setLabel(e.target.value)}
                  autoFocus
                  required
                />
                <p className="text-sm text-muted-foreground">
                  Building name only, for example &lsquo;Roble&rsquo;. No room numbers.
                </p>
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setPicked(null)}>
                  Back
                </Button>
                <Button type="submit" className="flex-1" disabled={pending || !label.trim()}>
                  {pending ? "Saving…" : "Save pin"}
                </Button>
              </div>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}
