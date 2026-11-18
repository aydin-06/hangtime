"use client";

import { useCallback, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, ZoomControl, useMapEvents } from "react-leaflet";
import L, { type Map as LeafletMap } from "leaflet";
import { MapBridge } from "@/components/map/PickMode";
import { OSM_ATTRIBUTION, OSM_URL } from "@/components/map/PickMap";
import { PlaceSearch } from "@/components/map/PlaceSearch";
import { homeMarkerHtml } from "@/components/map/icons";
import { useBrokenPhotos } from "@/components/map/photos";
import type { GeocodeResult } from "@/lib/geocode-core";

export type LatLngLite = { lat: number; lng: number };

function ClickToMove({ onMove }: { onMove: (p: LatLngLite) => void }) {
  useMapEvents({ click: (e) => onMove({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

/**
 * The inline pick map on the Home step: a building search on top, the member's own avatar as the pin (drag it, or
 * tap the map, to move it) and a dark hint until the pin has been moved. 330 px tall with 18 px corners.
 */
export default function HomePinMap({
  center,
  zoom,
  pos,
  moved,
  marker,
  onMove,
  onSearch,
}: {
  center: LatLngLite;
  zoom: number;
  pos: LatLngLite | null;
  moved: boolean;
  marker: { name: string; color: string; photoUrl: string | null };
  onMove: (p: LatLngLite) => void;
  onSearch: (r: GeocodeResult) => void;
}) {
  const [map, setMap] = useState<LeafletMap | null>(null);
  const onMap = useCallback((m: LeafletMap) => setMap(m), []);
  const broken = useBrokenPhotos([{ id: "me", url: marker.photoUrl }]);
  const photo = broken.has("me") ? null : marker.photoUrl;
  const icon = useMemo(
    () => L.divIcon({ className: "hangtime-marker", html: homeMarkerHtml(marker.name, marker.color, photo), iconSize: [34, 34], iconAnchor: [17, 17] }),
    [marker.name, marker.color, photo],
  );
  const start = pos ?? center;

  return (
    <div className="relative h-[330px] overflow-hidden rounded-[18px] bg-sand">
      <MapContainer center={[start.lat, start.lng]} zoom={pos ? Math.max(zoom, 17) : zoom} className="h-full w-full" zoomControl={false} scrollWheelZoom>
        <TileLayer url={OSM_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
        <ZoomControl position="bottomright" />
        <MapBridge onMap={onMap} />
        <ClickToMove onMove={onMove} />
        {pos && (
          <Marker
            position={[pos.lat, pos.lng]}
            icon={icon}
            draggable
            title="Your home pin. Drag to move it."
            eventHandlers={{
              dragend: (e) => {
                const ll = (e.target as L.Marker).getLatLng();
                onMove({ lat: ll.lat, lng: ll.lng });
              },
            }}
          />
        )}
      </MapContainer>
      <div className="absolute inset-x-3 top-3 z-10">
        <PlaceSearch
          onChoose={(r) => {
            map?.setView([r.lat, r.lng], 17);
            onSearch(r);
          }}
        />
      </div>
      {pos && !moved && (
        <p className="pointer-events-none absolute bottom-4 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white">
          Drag to move the pin
        </p>
      )}
    </div>
  );
}
