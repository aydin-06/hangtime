"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { WELCOME_PRIMARY, WELCOME_TEXT_BUTTON, WelcomeHeading } from "@/components/onboarding/parts";
import { setHome } from "@/lib/actions/profile";
import type { LatLngLite } from "@/components/onboarding/HomePinMap";

const HomePinMap = dynamic(() => import("./HomePinMap"), {
  ssr: false,
  loading: () => <Skeleton className="h-[330px] w-full rounded-[18px]" />,
});

export function HomeStep({
  groupName,
  center,
  zoom,
  initial,
  marker,
}: {
  groupName: string;
  center: LatLngLite;
  zoom: number;
  initial: { label: string; lat: number; lng: number } | null;
  marker: { name: string; color: string; photoUrl: string | null };
}) {
  const router = useRouter();
  const [pos, setPos] = useState<LatLngLite | null>(initial ? { lat: initial.lat, lng: initial.lng } : null);
  const [label, setLabel] = useState(initial?.label ?? "");
  const [moved, setMoved] = useState(!!initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Not a <form>: the place search on the map is one, and forms can't nest.
  function save() {
    setError(null);
    if (!pos || !label.trim()) return;
    start(async () => {
      const res = await setHome({ label, ...pos });
      if (!res.ok) return setError(res.error);
      router.push("/welcome/calendar");
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <WelcomeHeading title="Where do you live?" help="Search your dorm or building, then drag the pin. It helps the group pick places close to everyone." />

      <div className="mt-4">
        <HomePinMap
          center={center}
          zoom={zoom}
          pos={pos}
          moved={moved}
          marker={marker}
          onMove={(p) => {
            setPos(p);
            setMoved(true);
          }}
          onSearch={(r) => {
            setPos({ lat: r.lat, lng: r.lng });
            setMoved(false);
            setLabel(r.name.slice(0, 40));
          }}
        />
      </div>

      {pos && (
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="welcome-building">Building</Label>
          <Input
            id="welcome-building"
            value={label}
            maxLength={40}
            placeholder="Roble"
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              }
            }}
            aria-invalid={!!error}
            className="h-11 rounded-xl bg-surface"
          />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}

      <p className="mt-3 flex items-start gap-2 text-[0.8125rem] text-muted-foreground">
        <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        Only the {groupName} can see it. Use your building, not a room number.
      </p>

      <div className="mt-auto space-y-1 pt-6">
        <button type="button" onClick={save} className={WELCOME_PRIMARY} disabled={pending || !pos || !label.trim()}>
          {pending ? "Saving…" : "Save my pin"}
        </button>
        <Link href="/welcome/calendar" className={WELCOME_TEXT_BUTTON}>
          Skip for now
        </Link>
      </div>
    </div>
  );
}
