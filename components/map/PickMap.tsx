"use client";

import { useCallback, useState } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import type { Map as LeafletMap } from "leaflet";
import { CenterCrosshair, MapBridge, PickBar } from "./PickMode";

export const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * A small standalone map in pick mode: pan under the crosshair, then tap
 * "Use this spot". Used by Settings for the home pin.
 */
export default function PickMap({
  center,
  zoom,
  initial,
  hint,
  onConfirm,
  onCancel,
}: {
  center: { lat: number; lng: number };
  zoom: number;
  initial?: { lat: number; lng: number } | null;
  hint: string;
  onConfirm: (pos: { lat: number; lng: number }) => void;
  onCancel: () => void;
}) {
  const [map, setMap] = useState<LeafletMap | null>(null);
  const onMap = useCallback((m: LeafletMap) => setMap(m), []);
  const start = initial ?? center;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl">
      <MapContainer
        center={[start.lat, start.lng]}
        zoom={initial ? Math.max(zoom, 17) : zoom}
        className="h-full w-full"
        scrollWheelZoom
      >
        <TileLayer url={OSM_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
        <MapBridge onMap={onMap} />
      </MapContainer>
      <CenterCrosshair />
      <PickBar
        hint={hint}
        onCancel={onCancel}
        onUse={() => {
          if (!map) return;
          const c = map.getCenter();
          onConfirm({ lat: c.lat, lng: c.lng });
        }}
      />
    </div>
  );
}
