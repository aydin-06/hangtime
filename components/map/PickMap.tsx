"use client";

import { useCallback, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, ZoomControl } from "react-leaflet";
import L, { type Map as LeafletMap } from "leaflet";
import { CenterCrosshair, MapBridge, PickBar } from "./PickMode";
import { PlaceSearch } from "./PlaceSearch";
import { homeMarkerHtml } from "./icons";
import { useBrokenPhotos } from "./photos";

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
  homeMarker,
  searchText,
  onConfirm,
  onCancel,
}: {
  center: { lat: number; lng: number };
  zoom: number;
  initial?: { lat: number; lng: number } | null;
  hint: string;
  /** When setting your own home: draw your current pin (photo or initial) at `initial` while you reposition. */
  homeMarker?: { name: string; color: string; photoUrl?: string | null };
  /** Run the place search once for this text when the map opens (the "Add to map" flow). */
  searchText?: string;
  onConfirm: (pos: { lat: number; lng: number }) => void;
  onCancel: () => void;
}) {
  const [map, setMap] = useState<LeafletMap | null>(null);
  const onMap = useCallback((m: LeafletMap) => setMap(m), []);
  const start = initial ?? center;
  const broken = useBrokenPhotos([{ id: "me", url: homeMarker?.photoUrl }]);
  const photo = broken.has("me") ? null : homeMarker?.photoUrl;
  const homeIcon = useMemo(
    () =>
      homeMarker
        ? L.divIcon({ className: "hangtime-marker", html: homeMarkerHtml(homeMarker.name, homeMarker.color, photo), iconSize: [34, 34], iconAnchor: [17, 17] })
        : null,
    [homeMarker, photo],
  );

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl">
      <MapContainer
        center={[start.lat, start.lng]}
        zoom={initial ? Math.max(zoom, 17) : zoom}
        className="h-full w-full"
        scrollWheelZoom
        zoomControl={false}
      >
        <TileLayer url={OSM_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
        <ZoomControl position="topright" />
        <MapBridge onMap={onMap} />
        {initial && homeIcon && <Marker position={[initial.lat, initial.lng]} icon={homeIcon} interactive={false} />}
      </MapContainer>
      <CenterCrosshair />
      {/* Search sits at the top, leaving room at the right for the zoom buttons (they would be hidden behind the action bar at the bottom). */}
      <div className="absolute left-3 right-14 top-3 z-10">
        <PlaceSearch initialQuery={searchText} onChoose={(r) => map?.setView([r.lat, r.lng], 17)} />
      </div>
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
