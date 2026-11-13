"use client";

import { useMemo } from "react";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import L from "leaflet";
import { OSM_ATTRIBUTION, OSM_URL } from "@/components/map/PickMap";
import { placeMarkerHtml } from "@/components/map/icons";
import type { PlaceCategory } from "@/lib/types";

export default function MiniMapInner({
  lat,
  lng,
  category,
  name,
}: {
  lat: number;
  lng: number;
  category: string;
  name: string;
}) {
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "hangtime-marker",
        html: placeMarkerHtml(category as PlaceCategory, true),
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      }),
    [category],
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
