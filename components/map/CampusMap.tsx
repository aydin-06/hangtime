"use client";

import { useCallback, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, ZoomControl } from "react-leaflet";
import L, { type Map as LeafletMap } from "leaflet";
import { Home as HomeIcon, MapPin, Plus } from "lucide-react";
import { CenterCrosshair, MapBridge, PickBar } from "./PickMode";
import { OSM_ATTRIBUTION, OSM_URL } from "./PickMap";
import { PlaceSearch } from "./PlaceSearch";
import { PlaceCard } from "./PlaceCard";
import { PlaceForm } from "./PlaceForm";
import { CategoryIcon, homeMarkerHtml, placeMarkerHtml, starSvg } from "./icons";
import { useBrokenPhotos, useRefreshBeforeExpiry } from "./photos";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { Button } from "@/components/ui/button";
import { CATEGORIES, matchesAnyCategory } from "@/lib/places";
import { walkMinutes } from "@/lib/geo";
import { MEDAL_COLORS, medalName, type PlaceRank } from "@/lib/places-rank";
import { cn } from "@/lib/utils";
import type { Home, Place, PlaceCategory } from "@/lib/types";

type MemberLite = { id: string; name: string; color: string; avatarUrl?: string | null };

export default function CampusMap({
  center,
  zoom,
  initialPlaces,
  ranks = {},
  homes,
  members,
  meId,
  isAdmin,
  focusPlaceId,
}: {
  center: { lat: number; lng: number };
  zoom: number;
  initialPlaces: Place[];
  /** Hang counts and medals by place id (last 3 months). */
  ranks?: Record<string, PlaceRank>;
  homes: Home[];
  members: MemberLite[];
  meId: string;
  isAdmin: boolean;
  focusPlaceId?: string;
}) {
  const [map, setMap] = useState<LeafletMap | null>(null);
  const onMap = useCallback((m: LeafletMap) => setMap(m), []);

  const [places, setPlaces] = useState(initialPlaces);
  const [showPlaces, setShowPlaces] = useState(true);
  const [showHomes, setShowHomes] = useState(true);
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [activeCats, setActiveCats] = useState<PlaceCategory[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(focusPlaceId ?? null);
  const [selectedHome, setSelectedHome] = useState<string | null>(null);

  const [picking, setPicking] = useState(false);
  const [pickedAt, setPickedAt] = useState<{ lat: number; lng: number } | null>(null);
  const [suggestedName, setSuggestedName] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Place | null>(null);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  // Pin photos: fall back to the initial for a photo that fails to load, and re-fetch the member list
  // (new signed links) before the old ones expire.
  const brokenPhotos = useBrokenPhotos(members.map((m) => ({ id: m.id, url: m.avatarUrl })));
  useRefreshBeforeExpiry(members.map((m) => m.avatarUrl ?? "").join("|"));
  const selected = places.find((p) => p.id === selectedId) ?? null;
  const myHome = homes.find((h) => h.user_id === meId) ?? null;

  const visiblePlaces = useMemo(
    () =>
      showPlaces
        ? places.filter((p) => matchesAnyCategory(p, activeCats) && (!favouritesOnly || !!ranks[p.id]?.medal))
        : [],
    [places, showPlaces, activeCats, favouritesOnly, ranks],
  );
  const anyMedal = useMemo(() => places.some((p) => !!ranks[p.id]?.medal), [places, ranks]);

  const placeIcons = useMemo(() => {
    const out = new Map<string, L.DivIcon>();
    for (const p of visiblePlaces) {
      const isSel = p.id === selectedId;
      out.set(
        p.id,
        L.divIcon({
          className: "hangtime-marker",
          html: placeMarkerHtml(p.category, isSel, p.name, ranks[p.id]?.medal),
          iconSize: isSel ? [44, 44] : [36, 36],
          iconAnchor: isSel ? [22, 22] : [18, 18],
        }),
      );
    }
    return out;
  }, [visiblePlaces, selectedId, ranks]);

  const homeIcons = useMemo(() => {
    const out = new Map<string, L.DivIcon>();
    for (const h of homes) {
      const m = memberById.get(h.user_id);
      if (!m) continue;
      const photo = brokenPhotos.has(m.id) ? null : m.avatarUrl;
      out.set(
        h.user_id,
        L.divIcon({ className: "hangtime-marker", html: homeMarkerHtml(m.name, m.color, photo), iconSize: [34, 34], iconAnchor: [17, 17] }),
      );
    }
    return out;
  }, [homes, memberById, brokenPhotos]);

  function toggleCat(c: PlaceCategory) {
    setActiveCats((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  const selectedHomeData = homes.find((h) => h.user_id === selectedHome) ?? null;
  const selectedHomeMember = selectedHomeData ? memberById.get(selectedHomeData.user_id) : null;

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        zoomControl={false}
        className="h-full w-full"
        scrollWheelZoom
      >
        <TileLayer url={OSM_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
        <ZoomControl position="bottomright" />
        <MapBridge onMap={onMap} />

        {visiblePlaces.map((p) => (
          <Marker
            key={p.id}
            position={[p.lat, p.lng]}
            icon={placeIcons.get(p.id)}
            title={medalName(p.name, ranks[p.id])}
            alt={medalName(p.name, ranks[p.id])}
            eventHandlers={{
              click: () => {
                if (picking) return;
                setSelectedId(p.id);
                setSelectedHome(null);
                map?.panTo([p.lat, p.lng]);
              },
            }}
          />
        ))}

        {showHomes &&
          homes.map((h) => {
            const m = memberById.get(h.user_id);
            if (!m) return null;
            return (
              <Marker
                key={h.user_id}
                position={[h.lat, h.lng]}
                title={`${m.name}'s home`}
                icon={homeIcons.get(h.user_id)}
                eventHandlers={{
                  click: () => {
                    if (picking) return;
                    setSelectedHome(h.user_id);
                    setSelectedId(null);
                  },
                }}
              />
            );
          })}
      </MapContainer>

      {/* While placing a pin, search replaces the filters at the top */}
      {picking && (
        <div className="absolute inset-x-0 top-0 z-10 p-3">
          <div className="mx-auto max-w-lg">
            <PlaceSearch
              onChoose={(r) => {
                map?.setView([r.lat, r.lng], 17);
                setSuggestedName(r.name);
              }}
            />
          </div>
        </div>
      )}

      {/* Top controls */}
      <div className={cn("absolute inset-x-0 top-0 z-10 space-y-2 p-3", picking && "hidden")}>
        <div className="flex flex-wrap items-center gap-2">
          <Chip active={showPlaces} onClick={() => setShowPlaces((v) => !v)}>
            <MapPin className="size-4" aria-hidden /> Places
          </Chip>
          <Chip active={showHomes} onClick={() => setShowHomes((v) => !v)}>
            <HomeIcon className="size-4" aria-hidden /> Homes
          </Chip>
          <Chip active={favouritesOnly} onClick={() => setFavouritesOnly((v) => !v)}>
            <span aria-hidden className="flex" dangerouslySetInnerHTML={{ __html: starSvg(16, MEDAL_COLORS.gold, "#1E2A26") }} /> Favourites
          </Chip>
          <Button
            type="button"
            className="ml-auto bg-terracotta-deep text-white shadow-[0_2px_8px_rgba(30,42,38,.18)] hover:bg-terracotta-deep/90"
            onClick={() => {
              setSelectedId(null);
              setSelectedHome(null);
              setSuggestedName("");
              setPicking(true);
            }}
            disabled={picking}
          >
            <Plus /> Add place
          </Button>
        </div>
        {showPlaces && anyMedal && (
          <ul aria-label="Star key" className="flex w-fit items-center gap-3.5 rounded-full bg-surface px-3 py-1.5 text-xs font-semibold shadow-[0_2px_8px_rgba(30,42,38,.14)]">
            {(
              [
                ["gold", "1 to 3"],
                ["silver", "4 to 6"],
                ["bronze", "7 to 9"],
              ] as const
            ).map(([m, text]) => (
              <li key={m} className="flex items-center gap-1.5">
                <span aria-hidden className="flex" dangerouslySetInnerHTML={{ __html: starSvg(15, MEDAL_COLORS[m], "#1E2A26") }} />
                <span>
                  <span className="sr-only">{m}, </span>
                  {text}
                </span>
              </li>
            ))}
          </ul>
        )}
        {showPlaces && (
          <div
            className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]"
            role="group"
            aria-label="Filter places by category"
          >
            {CATEGORIES.map((c) => (
              <Chip key={c.value} active={activeCats.includes(c.value)} onClick={() => toggleCat(c.value)}>
                <CategoryIcon category={c.value} className="size-4" /> {c.label}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {/* Empty state */}
      {places.length === 0 && !picking && (
        <div className="pointer-events-none absolute inset-x-3 top-1/3 z-10 flex justify-center">
          <div className="card-surface pointer-events-auto max-w-xs p-4 text-center">
            <p className="font-display text-lg">Add the first spot</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Pin the places your group actually goes: a coffee spot, a study room, a favorite lawn.
            </p>
          </div>
        </div>
      )}

      {/* Pick mode */}
      {picking && (
        <>
          <CenterCrosshair />
          <PickBar
            hint="Pan the map to position the crosshair over the spot."
            onCancel={() => setPicking(false)}
            onUse={() => {
              if (!map) return;
              const c = map.getCenter();
              setPickedAt({ lat: c.lat, lng: c.lng });
              setEditing(null);
              setPicking(false);
              setFormOpen(true);
            }}
          />
        </>
      )}

      {/* Selected place or home */}
      {!picking && selected && (
        <div className="absolute inset-x-3 bottom-3 z-10 mx-auto max-w-lg">
          <PlaceCard
            place={selected}
            canEdit={selected.created_by === meId || isAdmin}
            walk={myHome ? walkMinutes(myHome, selected) : null}
            rank={ranks[selected.id] ?? null}
            onClose={() => setSelectedId(null)}
            onEdit={() => {
              setEditing(selected);
              setFormOpen(true);
            }}
          />
        </div>
      )}
      {!picking && selectedHomeData && selectedHomeMember && (
        <div className="absolute inset-x-3 bottom-3 z-10 mx-auto max-w-sm">
          <div className="card-surface flex items-center gap-3 p-4">
            <MemberAvatar name={selectedHomeMember.name} color={selectedHomeMember.color} size={40} ring src={selectedHomeMember.avatarUrl} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{selectedHomeMember.name}</p>
              <p className="truncate text-sm text-muted-foreground">{selectedHomeData.label}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSelectedHome(null)}>
              Close
            </Button>
          </div>
        </div>
      )}

      <PlaceForm
        open={formOpen}
        onOpenChange={setFormOpen}
        place={editing}
        location={pickedAt}
        suggestedName={suggestedName}
        onSaved={(p) => {
          setPlaces((prev) =>
            prev.some((x) => x.id === p.id) ? prev.map((x) => (x.id === p.id ? p : x)) : [...prev, p],
          );
          setSelectedId(p.id);
        }}
        onDeleted={(id) => {
          setPlaces((prev) => prev.filter((x) => x.id !== id));
          setSelectedId(null);
        }}
      />
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold shadow-[0_2px_8px_rgba(30,42,38,.14)] transition-colors duration-150",
        active
          ? "border-cypress bg-cypress text-white"
          : "border-line bg-surface text-muted-foreground hover:bg-sand",
      )}
    >
      {children}
    </button>
  );
}
