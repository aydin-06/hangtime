"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { AddToMapSheet } from "./AddToMapSheet";
import { PlacePicker } from "./PlacePicker";
import { PlanColorField } from "./PlanColorField";
import { PlanSuccessSheet } from "./PlanSuccessSheet";
import { DEFAULT_PLAN_COLOR, type PlanColorKey } from "@/lib/colors";
import { freeMembersFor } from "@/lib/availability";
import { deserializeAvailability, type SerializedAvailability } from "@/lib/availability-serial";
import { createPlan, updatePlan } from "@/lib/actions/plans";
import { publicEnv } from "@/lib/env";
import { rankPlacesForPeople } from "@/lib/geo";
import { isOpenDuring, placeCategories } from "@/lib/places";
import type { Choice, HomeOption, PlaceOption } from "@/lib/place-picker";
import { parsePtInput } from "@/lib/time";
import { buildPlanMessage } from "@/lib/whatsapp";
import type { Home, Place } from "@/lib/types";

export type PlanFormInitial = {
  title: string;
  date: string; // yyyy-MM-dd
  start: string; // HH:mm
  end: string;
  placeId: string | null;
  customLocation: string;
  description: string;
  minIn: number;
  tripId: string | null;
  color: PlanColorKey;
  homeUserId: string | null; // set when the plan is held at a member's home pin
};

type MemberLite = { id: string; name: string; color: string; avatarUrl?: string | null };

export function PlanForm({
  mode,
  initial,
  places,
  homes,
  availability,
  members,
  meId,
  trips = [],
  map,
  onDone,
}: {
  mode: { kind: "create" } | { kind: "edit"; planId: string };
  initial: PlanFormInitial;
  places: Place[];
  homes: Home[];
  availability: SerializedAvailability;
  members: MemberLite[];
  /** The signed-in member: their own home is listed first, as "My place". */
  meId: string;
  /** Upcoming trips for the "For a trip" select (plus this plan's own trip when editing). */
  trips?: { id: string; name: string }[];
  /** Where the "Add to map" pick map starts. Without it, the button is hidden. */
  map?: { center: { lat: number; lng: number }; zoom: number };
  onDone?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [date, setDate] = useState(initial.date);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  // Places can grow while the form is open ("Add to map"), so the list is state.
  const [placeList, setPlaceList] = useState(places);
  // Where: one choice. It is saved into the same stored fields as before (place_id, home_user_id,
  // custom_location). A plan whose home pin has since been removed keeps its text as typed text.
  const [choice, setChoice] = useState<Choice>(() => {
    if (initial.homeUserId && homes.some((h) => h.user_id === initial.homeUserId)) return { kind: "home", userId: initial.homeUserId };
    if (initial.placeId) return { kind: "place", id: initial.placeId };
    if (initial.customLocation.trim()) return { kind: "text", text: initial.customLocation.trim() };
    return null;
  });
  const [addToMapText, setAddToMapText] = useState<string | null>(null);
  const [color, setColor] = useState<PlanColorKey>(initial.color ?? DEFAULT_PLAN_COLOR);
  const [description, setDescription] = useState(initial.description);
  const [minIn, setMinIn] = useState(String(initial.minIn));
  const [tripId, setTripId] = useState<string | null>(initial.tripId);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ id: string; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const data = useMemo(() => {
    const d = deserializeAvailability(availability);
    // When editing, the plan's own confirmation shouldn't make its RSVPs look busy.
    return mode.kind === "edit"
      ? { ...d, confirmedPlans: d.confirmedPlans.filter((p) => p.id !== mode.planId) }
      : d;
  }, [availability, mode]);

  const span = useMemo(() => {
    if (!date || !start || !end) return null;
    const s = parsePtInput(date, start);
    const e = parsePtInput(date, end);
    return e > s ? { s, e } : null;
  }, [date, start, end]);

  const freeIds = useMemo(
    () => (span ? freeMembersFor(span.s, span.e, data) : members.map((m) => m.id)),
    [span, data, members],
  );
  const notFree = members.filter((m) => !freeIds.includes(m.id));

  const homeByUser = useMemo(() => new Map(homes.map((h) => [h.user_id, h])), [homes]);
  const ranked = useMemo(() => {
    const pins = freeIds.map((id) => homeByUser.get(id) ?? null);
    const withWalk = rankPlacesForPeople(placeList, pins);
    return withWalk.map((r) => ({
      ...r,
      closed: span ? !isOpenDuring(r.place.hours, span.s, span.e) : false,
    }));
  }, [placeList, freeIds, homeByUser, span]);

  // Friends' places: one entry per member with a home pin, ranked by walk like the map places. The
  // viewer's own comes first, as "My place".
  const homeEntries = useMemo(() => {
    const byId = new Map(members.map((m) => [m.id, m]));
    const entries = homes
      .map((h) => ({ userId: h.user_id, member: byId.get(h.user_id), label: h.label, lat: h.lat, lng: h.lng }))
      .filter((e): e is typeof e & { member: MemberLite } => !!e.member)
      .map((e) => ({ ...e, name: e.member.name, color: e.member.color, avatarUrl: e.member.avatarUrl, mine: e.userId === meId }));
    const pins = freeIds.map((id) => homeByUser.get(id) ?? null);
    const ranked = rankPlacesForPeople(entries, pins);
    const rows = ranked.map((r) => ({ ...r.place, avgWalk: r.avgWalk, counted: r.counted }));
    return [...rows.filter((r) => r.mine), ...rows.filter((r) => !r.mine)];
  }, [homes, members, meId, freeIds, homeByUser]);
  const chosenHome = choice?.kind === "home" ? homeEntries.find((e) => e.userId === choice.userId) : undefined;
  const homeText = (e: { name: string; label: string }) => `${e.name}'s place (${e.label})`;


  // What the picker lists: places with their walk and "closed then", and friends' places.
  const placeOptions: PlaceOption[] = ranked.map(({ place, avgWalk, counted, closed }) => ({
    id: place.id,
    name: place.name,
    categories: placeCategories(place),
    avgWalk,
    counted,
    closed,
  }));
  const homeOptions: HomeOption[] = homeEntries.map((e) => ({
    userId: e.userId,
    name: e.name,
    label: e.label,
    mine: e.mine,
    avgWalk: e.avgWalk,
    counted: e.counted,
    color: e.color,
    avatarUrl: e.avatarUrl,
  }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!span) return setError("The end time has to be after the start.");
    if (!choice || (choice.kind === "text" && !choice.text.trim()) || (choice.kind === "home" && !chosenHome)) return setError("Pick a place or type a location.");
    const input = {
      title,
      description,
      placeId: choice.kind === "place" ? choice.id : null,
      // A home also writes its text as the location, so the plan still reads well if the pin goes.
      customLocation: choice.kind === "text" ? choice.text : chosenHome ? homeText(chosenHome) : undefined,
      homeUserId: chosenHome ? chosenHome.userId : null,
      color,
      startsAt: span.s.toISOString(),
      endsAt: span.e.toISOString(),
      minIn: Number(minIn) || 1,
      tripId,
    };
    startTransition(async () => {
      if (mode.kind === "edit") {
        const res = await updatePlan(mode.planId, input);
        if (!res.ok) return setError(res.error);
        toast.success("Plan updated");
        router.refresh();
        onDone?.();
        return;
      }
      const res = await createPlan(input, "manual");
      if (!res.ok) return setError(res.error);
      const where =
        choice.kind === "text"
          ? choice.text.trim()
          : chosenHome
            ? homeText(chosenHome)
            : (placeList.find((p) => p.id === (choice.kind === "place" ? choice.id : ""))?.name ?? "TBD");
      setSuccess({
        id: res.data.id,
        message: buildPlanMessage({
          id: res.data.id,
          title: title.trim(),
          startsAt: span.s,
          endsAt: span.e,
          where,
          inCount: 1,
          minIn: input.minIn,
          tripName: trips.find((t) => t.id === tripId)?.name ?? null,
          siteUrl: publicEnv.siteUrl,
        }),
      });
    });
  }

  return (
    <>
      <form onSubmit={submit} className="space-y-6" noValidate>
        <div className="space-y-2">
          <Label htmlFor="plan-title">What&apos;s the plan?</Label>
          <Input
            id="plan-title"
            value={title}
            maxLength={80}
            placeholder="Boba run, study jam, pickup frisbee…"
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <fieldset className="space-y-3">
          <legend className="mb-1 flex items-center gap-2 text-sm font-medium">
            <Clock className="size-4" aria-hidden /> When
          </legend>
          <div className="space-y-2">
            <Label htmlFor="plan-date" className="sr-only">
              Date
            </Label>
            <Input id="plan-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="plan-start">Starts</Label>
              <Input id="plan-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-end">Ends</Label>
              <Input id="plan-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} required />
            </div>
          </div>
          {span && (
            <div className="rounded-2xl bg-sand p-3 text-sm" aria-live="polite">
              <p className="font-medium">
                {freeIds.length} of {members.length} free at this time
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {members
                  .filter((m) => freeIds.includes(m.id))
                  .map((m) => (
                    <MemberAvatar key={m.id} name={m.name} color={m.color} size={26} src={m.avatarUrl} />
                  ))}
              </div>
              {notFree.length > 0 && (
                <p className="mt-2 text-muted-foreground">
                  Not free: {notFree.map((m) => m.name).join(", ")}
                </p>
              )}
            </div>
          )}
        </fieldset>

        <div className="space-y-2">
          <PlacePicker
            value={choice}
            onChange={setChoice}
            places={placeOptions}
            homes={homeOptions}
            byWalk={!!span}
            onAddToMap={map ? setAddToMapText : undefined}
          />
          {span && (placeOptions.some((p) => p.counted > 0) || homeOptions.some((h) => h.counted > 0)) && (
            <p className="text-xs text-muted-foreground">Sorted by walk from the homes of people free at this time. Walks are estimates.</p>
          )}
        </div>

        <PlanColorField value={color} onChange={setColor} />

        <div className="space-y-2">
          <Label htmlFor="plan-desc">Details (optional)</Label>
          <Textarea
            id="plan-desc"
            value={description}
            maxLength={500}
            placeholder="Anything people should know?"
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {trips.length > 0 && (
          <div className="space-y-2">
            <Label htmlFor="plan-trip">For a trip</Label>
            <select
              id="plan-trip"
              value={tripId ?? ""}
              onChange={(e) => setTripId(e.target.value || null)}
              className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="">Not for a trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <p className="text-sm text-muted-foreground">A planning meeting shows up on that trip&apos;s page.</p>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="plan-min">Minimum people</Label>
          <Input
            id="plan-min"
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            className="w-28"
            value={minIn}
            onChange={(e) => setMinIn(e.target.value)}
          />
          <p className="text-sm text-muted-foreground">
            The plan confirms itself when this many people are in.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={pending || !title.trim()}>
          {pending ? "Saving…" : mode.kind === "edit" ? "Save changes" : "Post plan"}
        </Button>
      </form>

      {success && (
        <PlanSuccessSheet
          open
          planId={success.id}
          message={success.message}
          onClose={() => router.push(`/plans/${success.id}`)}
        />
      )}

      {/* A sibling of the form, not inside it: it holds its own form, and React events bubble through portals. */}
      {map && (
        <AddToMapSheet
          text={addToMapText}
          map={map}
          onAdded={(p) => {
            setPlaceList((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
            setChoice({ kind: "place", id: p.id }); // the new place replaces the typed text
            setAddToMapText(null);
            toast.success("Added to the map");
          }}
          onCancel={() => setAddToMapText(null)} // the typed text stays chosen
        />
      )}
    </>
  );
}
