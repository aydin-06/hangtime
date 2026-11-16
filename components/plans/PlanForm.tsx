"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Clock, MapPin, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { CategoryIcon } from "@/components/map/icons";
import { PlanSuccessSheet } from "./PlanSuccessSheet";
import { freeMembersFor } from "@/lib/availability";
import { deserializeAvailability, type SerializedAvailability } from "@/lib/availability-serial";
import { createPlan, updatePlan } from "@/lib/actions/plans";
import { publicEnv } from "@/lib/env";
import { rankPlacesForPeople } from "@/lib/geo";
import { CATEGORY_BY_VALUE, isOpenDuring } from "@/lib/places";
import { parsePtInput } from "@/lib/time";
import { buildPlanMessage } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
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
};

type MemberLite = { id: string; name: string; color: string };

export function PlanForm({
  mode,
  initial,
  places,
  homes,
  availability,
  members,
  trips = [],
  onDone,
}: {
  mode: { kind: "create" } | { kind: "edit"; planId: string };
  initial: PlanFormInitial;
  places: Place[];
  homes: Home[];
  availability: SerializedAvailability;
  members: MemberLite[];
  /** Upcoming trips for the "For a trip" select (plus this plan's own trip when editing). */
  trips?: { id: string; name: string }[];
  onDone?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [date, setDate] = useState(initial.date);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [placeId, setPlaceId] = useState<string | null>(initial.placeId);
  const [custom, setCustom] = useState(initial.customLocation);
  const [useCustom, setUseCustom] = useState(!initial.placeId && !!initial.customLocation);
  const [description, setDescription] = useState(initial.description);
  const [minIn, setMinIn] = useState(String(initial.minIn));
  const [tripId, setTripId] = useState<string | null>(initial.tripId);
  const [query, setQuery] = useState("");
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
    const withWalk = rankPlacesForPeople(places, pins);
    return withWalk.map((r) => ({
      ...r,
      closed: span ? !isOpenDuring(r.place.hours, span.s, span.e) : false,
    }));
  }, [places, freeIds, homeByUser, span]);

  const filtered = ranked.filter((r) =>
    r.place.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!span) return setError("The end time has to be after the start.");
    if (!placeId && !custom.trim()) return setError("Pick a place or type a location.");
    const input = {
      title,
      description,
      placeId: useCustom ? null : placeId,
      customLocation: useCustom ? custom : undefined,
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
      const where = useCustom
        ? custom.trim()
        : (places.find((p) => p.id === placeId)?.name ?? "TBD");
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
                    <MemberAvatar key={m.id} name={m.name} color={m.color} size={26} />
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

        <fieldset className="space-y-3">
          <legend className="mb-1 flex items-center gap-2 text-sm font-medium">
            <MapPin className="size-4" aria-hidden /> Where
          </legend>

          {!useCustom && (
            <>
              {places.length > 6 && (
                <Input
                  aria-label="Search places"
                  placeholder="Search places"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              )}
              {places.length === 0 ? (
                <p className="rounded-2xl bg-sand p-4 text-sm text-muted-foreground">
                  No places on the map yet. Type a location below, or add spots on the Map tab.
                </p>
              ) : (
                <ul className="max-h-72 space-y-1.5 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5">
                  {filtered.map(({ place, avgWalk, counted, closed }) => {
                    const selected = placeId === place.id;
                    const cat = CATEGORY_BY_VALUE[place.category];
                    return (
                      <li key={place.id}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setPlaceId(selected ? null : place.id)}
                          className={cn(
                            "flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150",
                            selected ? "bg-cypress text-white" : "hover:bg-sand",
                          )}
                        >
                          <span
                            className="flex size-9 shrink-0 items-center justify-center rounded-full text-white ring-2 ring-white"
                            style={{ background: cat.color }}
                          >
                            <CategoryIcon category={place.category} className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{place.name}</span>
                            <span className={cn("block text-sm", selected ? "text-white/85" : "text-muted-foreground")}>
                              {counted > 0 ? `about ${avgWalk} min average walk` : cat.label}
                              {closed && " · closed then"}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                  {filtered.length === 0 && (
                    <li className="p-3 text-sm text-muted-foreground">No places match.</li>
                  )}
                </ul>
              )}
              {span && ranked.some((r) => r.counted > 0) && (
                <p className="text-xs text-muted-foreground">
                  Sorted by walk from the homes of people free at this time. Walks are estimates.
                </p>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setUseCustom((v) => !v);
              if (!useCustom) setPlaceId(null);
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium hover:bg-sand"
          >
            <PenLine className="size-4" aria-hidden />
            {useCustom ? "Pick from the map instead" : "Use a custom location"}
          </button>
          {useCustom && (
            <div className="space-y-2">
              <Label htmlFor="plan-custom">Location</Label>
              <Input
                id="plan-custom"
                value={custom}
                maxLength={80}
                placeholder="My dorm lounge, the Quad, Palo Alto…"
                onChange={(e) => setCustom(e.target.value)}
              />
            </div>
          )}
        </fieldset>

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
    </>
  );
}
