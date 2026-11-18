"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { CategoryIcon } from "@/components/map/icons";
import { AddToMapSheet } from "@/components/plans/AddToMapSheet";
import { MiniMap } from "@/components/plans/MiniMap";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { addPlanPlace, dismissPlanPlace, linkPlanPlace, undoPlanPlace } from "@/lib/actions/plans";
import { matchLine, milesLabel, type PlaceMatch } from "@/lib/plan-place";
import { CATEGORIES, toggleCategory } from "@/lib/places";
import type { Place, PlaceCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

const SHEET_CLASS =
  "flex flex-col data-[side=bottom]:h-dvh rounded-none border-line bg-surface lg:top-6 lg:data-[side=bottom]:bottom-6 lg:data-[side=bottom]:h-auto lg:mx-auto lg:w-[calc(100%-3rem)] lg:max-w-xl lg:rounded-3xl lg:border";

type Step = "card" | "matches" | "details" | "pin";

/**
 * "Add {place} to the map?" on a confirmed plan whose location was typed in. The first search match is shown
 * on a small map; the creator can confirm it, look at the other matches, drop a pin by hand, or dismiss the
 * card for good. Adding shows a toast with Undo for 10 seconds.
 */
export function NewPlaceCard({
  planId,
  location,
  matches,
  map,
}: {
  planId: string;
  location: string;
  matches: PlaceMatch[];
  map: { center: { lat: number; lng: number }; zoom: number };
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("card");
  const [chosen, setChosen] = useState(0); // index into matches, for the matches sheet
  const [detail, setDetail] = useState<PlaceMatch | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const top = matches[0];

  function afterAdded(placeId: string, name: string, created: boolean) {
    setStep("card");
    toast(created ? `${name} is on the map` : `Linked to ${name} on the map`, {
      duration: 10_000,
      action: {
        label: "Undo",
        onClick: async () => {
          const res = await undoPlanPlace(planId, placeId, created);
          if (res.ok) toast("Put back the way it was");
          else toast.error(res.error);
          router.refresh();
        },
      },
    });
  }

  function dismiss() {
    setError(null);
    start(async () => {
      const res = await dismissPlanPlace(planId);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <section
      id="new-spot"
      aria-labelledby="new-spot-title"
      className="scroll-mt-20 space-y-3 rounded-[22px] border border-line bg-surface p-4 shadow-[0_2px_10px_rgba(30,42,38,.08)]"
    >
      <span className="inline-flex rounded-full bg-sun/35 px-2.5 py-1 text-xs font-bold text-ink">New spot</span>
      <h2 id="new-spot-title" className="font-display text-[22px] font-semibold leading-tight">
        Add {location} to the map?
      </h2>
      <p className="text-[0.9375rem] text-muted-foreground">We found a match. Is this the right place?</p>
      <div className="h-[130px] overflow-hidden rounded-[14px] bg-sand">
        <MiniMap key={`${top.lat},${top.lng}`} lat={top.lat} lng={top.lng} category="other" name={top.name} />
      </div>
      <div>
        <p className="font-semibold">{top.name}</p>
        <p className="text-[0.8125rem] text-muted-foreground">{matchLine(top)}</p>
      </div>
      <Button
        type="button"
        size="lg"
        className="h-12 w-full rounded-full"
        onClick={() => {
          setDetail(top);
          setStep("details");
        }}
      >
        Yes, that&apos;s it
      </Button>
      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" className="h-11 rounded-full bg-sand px-5 text-ink hover:bg-line" onClick={() => setStep("matches")}>
          Other matches
        </Button>
        <Button type="button" variant="ghost" className="ml-auto h-11 text-muted-foreground" onClick={dismiss} disabled={pending}>
          Don&apos;t add it
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {/* Other matches */}
      <Sheet open={step === "matches"} onOpenChange={(o) => !o && setStep("card")}>
        <SheetContent side="bottom" className={SHEET_CLASS}>
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">Which {location}?</SheetTitle>
            <SheetDescription className="sr-only">Pick the match that is the right place.</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4">
            <div className="h-[120px] overflow-hidden rounded-[14px] bg-sand">
              <MiniMap
                key={`${matches[chosen].lat},${matches[chosen].lng}`}
                lat={matches[chosen].lat}
                lng={matches[chosen].lng}
                category="other"
                name={matches[chosen].name}
              />
            </div>
            <div role="radiogroup" aria-label={`Matches for ${location}`} className="space-y-2">
              {matches.slice(0, 6).map((m, i) => (
                <label
                  key={`${m.lat},${m.lng}`}
                  className={cn(
                    "flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border bg-surface px-4 py-2.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cypress",
                    i === chosen ? "border-2 border-cypress" : "border-line",
                  )}
                >
                  <input type="radio" name="match" checked={i === chosen} onChange={() => setChosen(i)} className="peer sr-only" />
                  <span
                    aria-hidden
                    className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border-2", i === chosen ? "border-cypress" : "border-line")}
                  >
                    {i === chosen && <span className="size-3 rounded-full bg-cypress" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{m.name}</span>
                    <span className="block truncate text-[0.8125rem] text-muted-foreground">{m.address}</span>
                  </span>
                  <span className="shrink-0 text-[0.8125rem] text-muted-foreground">{milesLabel(m.miles)}</span>
                </label>
              ))}
            </div>
            <Button
              type="button"
              className="h-12 w-full rounded-full"
              onClick={() => {
                setDetail(matches[chosen]);
                setStep("details");
              }}
            >
              Use this one
            </Button>
            <Button type="button" variant="ghost" className="h-11 w-full text-cypress" onClick={() => setStep("pin")}>
              None of these, I&apos;ll drop a pin
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Name and categories */}
      <DetailsSheet
        match={step === "details" ? detail : null}
        onClose={() => setStep("card")}
        onAdd={async (name, categories) => {
          if (!detail) return "Pick a match first.";
          const res = await addPlanPlace(planId, { name, categories, lat: detail.lat, lng: detail.lng });
          if (!res.ok) return res.error;
          afterAdded(res.data.placeId, res.data.name, res.data.created);
          return null;
        }}
      />

      {/* Drop a pin by hand: the existing add-a-place flow, then link the plan to what it made */}
      <AddToMapSheet
        text={step === "pin" ? location : null}
        map={map}
        onCancel={() => setStep("card")}
        onAdded={async (place: Place) => {
          const res = await linkPlanPlace(planId, place.id);
          if (!res.ok) {
            setStep("card");
            toast.error(res.error);
            return;
          }
          afterAdded(place.id, place.name, true);
        }}
      />
    </section>
  );
}

function DetailsSheet({
  match,
  onClose,
  onAdd,
}: {
  match: PlaceMatch | null;
  onClose: () => void;
  onAdd: (name: string, categories: PlaceCategory[]) => Promise<string | null>;
}) {
  return (
    <Sheet open={!!match} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-3xl border-line bg-paper lg:top-6 lg:data-[side=bottom]:bottom-auto lg:mx-auto lg:w-[calc(100%-3rem)] lg:max-w-md lg:rounded-3xl lg:border">
        {match && <DetailsForm key={`${match.lat},${match.lng}`} match={match} onAdd={onAdd} />}
      </SheetContent>
    </Sheet>
  );
}

function DetailsForm({ match, onAdd }: { match: PlaceMatch; onAdd: (name: string, categories: PlaceCategory[]) => Promise<string | null> }) {
  const [name, setName] = useState(match.name.slice(0, 60));
  const [categories, setCategories] = useState<PlaceCategory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ready = name.trim().length > 0 && categories.length > 0;

  return (
    <form
      className="space-y-4 px-4 pb-6"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => setError(await onAdd(name.trim(), categories)));
      }}
    >
      <SheetHeader className="px-0">
        <SheetTitle className="font-display text-2xl">Almost there</SheetTitle>
        <SheetDescription>{match.address || match.name}</SheetDescription>
      </SheetHeader>
      <div className="space-y-1.5">
        <Label htmlFor="new-place-name">Name on the map</Label>
        <Input id="new-place-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="h-12 rounded-xl bg-surface" />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">
          What kind of place? <span className="font-normal text-muted-foreground">Pick any</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const on = categories.includes(c.value);
            return (
              <button
                key={c.value}
                type="button"
                aria-pressed={on}
                onClick={() => setCategories((prev) => toggleCategory(prev, c.value))}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-3.5 text-sm font-semibold transition-colors duration-150",
                  on ? "border-cypress bg-[#E3ECE6] text-ink" : "border-line bg-surface text-ink hover:bg-sand",
                )}
              >
                <CategoryIcon category={c.value} className="size-4" />
                {c.label}
                {on && <Check aria-hidden className="size-4" />}
              </button>
            );
          })}
        </div>
        {categories.length === 0 && <p className="text-xs text-muted-foreground">Pick at least one. The first one sets the map icon.</p>}
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="h-13 w-full rounded-full" disabled={!ready || pending}>
        {pending ? "Adding…" : "Add to the map"}
      </Button>
    </form>
  );
}
