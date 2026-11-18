"use client";

import { useMemo } from "react";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import L from "leaflet";
import { OSM_ATTRIBUTION, OSM_URL } from "@/components/map/PickMap";
import { homeMarkerHtml, placeMarkerHtml } from "@/components/map/icons";
import { useBrokenPhotos } from "@/components/map/photos";
import type { PlaceCategory } from "@/lib/types";

export default function MiniMapInner({
  lat,
  lng,
  category,
  name,
  home,
}: {
  lat: number;
  lng: number;
  category: string;
  name: string;
  home?: { name: string; color: string; photoUrl?: string | null };
}) {
  const broken = useBrokenPhotos([{ id: "home", url: home?.photoUrl }]);
  const photo = broken.has("home") ? null : home?.photoUrl;
  const icon = useMemo(
    () =>
      home
        ? L.divIcon({ className: "hangtime-marker", html: homeMarkerHtml(home.name, home.color, photo), iconSize: [34, 34], iconAnchor: [17, 17] })
        : L.divIcon({
            className: "hangtime-marker",
            html: placeMarkerHtml(category as PlaceCategory, true),
            iconSize: [44, 44],
            iconAnchor: [22, 22],
          }),
    [category, home, photo],
  );
  return (
    <div className="h-full min-h-[150px] w-full overflow-hidden">
      <MapContainer
        center={[lat, lng]}
        zoom={16}
        className="h-full w-full"
        zoomControl={false}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        keyboard={false}
      >
        <TileLayer url={OSM_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
        <Marker position={[lat, lng]} icon={icon} title={name} interactive={false} />
      </MapContainer>
    </div>
  );
}
