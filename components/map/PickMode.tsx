"use client";

import { useEffect } from "react";
import { useMap } from "react-leaflet";
import type { Map as LeafletMap } from "leaflet";
import { Crosshair as CrosshairIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Gives the parent a handle on the Leaflet map instance. */
export function MapBridge({ onMap }: { onMap: (map: LeafletMap) => void }) {
  const map = useMap();
  useEffect(() => {
    onMap(map);
  }, [map, onMap]);
  return null;
}

/** A fixed crosshair at the map's centre. The member pans the map under it. */
export function CenterCrosshair() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
    >
      <div className="relative size-14">
        <span className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-ink/70" />
        <span className="absolute left-0 top-1/2 h-0.5 w-full -translate-y-1/2 bg-ink/70" />
        <span className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-terracotta shadow" />
      </div>
    </div>
  );
}

/** Bottom bar for pick mode: "Use this spot" / Cancel. */
export function PickBar({
  hint,
  onUse,
  onCancel,
}: {
  hint: string;
  onUse: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="absolute inset-x-3 bottom-3 z-10 card-surface flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <CrosshairIcon className="size-4 shrink-0 text-terracotta" aria-hidden />
        {hint}
      </p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onCancel} className="flex-1 sm:flex-none">
          Cancel
        </Button>
        <Button type="button" onClick={onUse} className="flex-1 sm:flex-none">
          Use this spot
        </Button>
      </div>
    </div>
  );
}
