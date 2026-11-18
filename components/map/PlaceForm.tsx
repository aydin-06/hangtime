"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CategoryIcon } from "./icons";
import { createPlace, deletePlace, updatePlace } from "@/lib/actions/places";
import { CATEGORIES, placeCategories, toggleCategory } from "@/lib/places";
import { DAY_NAMES } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Hours, Place, PlaceCategory } from "@/lib/types";
import { RIGHT_PANEL_FROM_LG } from "@/lib/sheet-classes";

type DayHours = { open: boolean; from: string; to: string };

const pad = (n: number) => String(n).padStart(2, "0");
const toHHMM = (min: number) => `${pad(Math.floor((min % 1440) / 60))}:${pad(min % 60)}`;
const toMin = (hhmm: string, isEnd = false) => {
  const [h, m] = hhmm.split(":").map(Number);
  const v = h * 60 + m;
  return isEnd && v === 0 ? 1440 : v;
};

function daysFromHours(hours: Hours): DayHours[] {
  return Array.from({ length: 7 }, (_, i) => {
    const r = hours?.[String(i)]?.[0];
    return r
      ? { open: true, from: toHHMM(r[0]), to: toHHMM(r[1]) }
      : { open: hours == null, from: "09:00", to: "21:00" };
  });
}

export function PlaceForm({
  open,
  onOpenChange,
  place,
  location,
  suggestedName,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  place: Place | null; // null = adding
  location: { lat: number; lng: number } | null;
  /** The name of the search result the pin was placed with, used when the name field starts empty. */
  suggestedName?: string;
  onSaved: (place: Place) => void;
  onDeleted: (id: string) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className={cn("max-h-[92dvh] overflow-y-auto rounded-t-3xl border-line bg-surface", RIGHT_PANEL_FROM_LG, "lg:w-[28rem] lg:max-w-md")}
      >
          <SheetHeader>
            <SheetTitle className="text-2xl">{place ? "Edit place" : "Add a place"}</SheetTitle>
            <SheetDescription>
              A spot the group can meet at. Everyone in the group can see it.
            </SheetDescription>
          </SheetHeader>
        {/* Mounted only while open, so every open starts from the place's saved values */}
        <PlaceFormBody
          place={place}
          location={location}
          suggestedName={suggestedName}
          onSaved={onSaved}
          onDeleted={onDeleted}
          onClose={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

function PlaceFormBody({
  place,
  location,
  suggestedName,
  onSaved,
  onDeleted,
  onClose,
}: {
  place: Place | null;
  location: { lat: number; lng: number } | null;
  suggestedName?: string;
  onSaved: (place: Place) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(place?.name ?? suggestedName ?? "");
  const [description, setDescription] = useState(place?.description ?? "");
  // Chosen in order: the first one is the main category and sets the map icon.
  const [categories, setCategories] = useState<PlaceCategory[]>(() => (place ? placeCategories(place) : ["food"]));
  const [indoor, setIndoor] = useState(place?.indoor ?? false);
  const [minGroup, setMinGroup] = useState(String(place?.min_group ?? 2));
  const [maxGroup, setMaxGroup] = useState(place?.max_group != null ? String(place.max_group) : "");
  const [hoursOn, setHoursOn] = useState(!!place?.hours);
  const [days, setDays] = useState<DayHours[]>(() => daysFromHours(place?.hours ?? null));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  const pos = place ? { lat: place.lat, lng: place.lng } : location;

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!pos) return;
    let hours: Hours = null;
    if (hoursOn) {
      hours = {};
      for (let i = 0; i < 7; i++) {
        const d = days[i];
        hours[String(i)] = d.open ? [[toMin(d.from), toMin(d.to, true)]] : [];
      }
    }
    const input = {
      name,
      description,
      categories,
      indoor,
      minGroup: Number(minGroup) || 1,
      maxGroup: maxGroup.trim() === "" ? null : Number(maxGroup),
      hours,
      lat: pos.lat,
      lng: pos.lng,
    };
    startTransition(async () => {
      const res = place ? await updatePlace(place.id, input) : await createPlace(input);
      if (!res.ok) return void toast.error(res.error);
      toast.success(place ? "Place updated" : "Place added");
      onSaved(res.data);
      onClose();
    });
  }

  function remove() {
    if (!place) return;
    startTransition(async () => {
      const res = await deletePlace(place.id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Place deleted");
      onDeleted(place.id);
      setConfirmDelete(false);
      onClose();
    });
  }

  return (
    <>
      <form onSubmit={save} className="space-y-5 px-4 pb-4">
            <div className="space-y-2">
              <Label htmlFor="place-name">Name</Label>
              <Input
                id="place-name"
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                placeholder="Coupa Café"
                required
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Categories</legend>
              <p className="text-xs text-muted-foreground">Pick all that fit. The first one sets the map icon.</p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => {
                  const active = categories.includes(c.value);
                  const main = categories[0] === c.value;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategories((prev) => toggleCategory(prev, c.value))}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-150",
                        active
                          ? "border-cypress bg-cypress text-white"
                          : "border-line bg-sand text-ink hover:bg-line/60",
                      )}
                    >
                      <CategoryIcon category={c.value} className="size-4" />
                      {c.label}
                      {main && <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide">Main</span>}
                    </button>
                  );
                })}
              </div>
              {categories.length === 0 && <p className="text-xs text-danger">Pick at least one category.</p>}
            </fieldset>

            <div className="space-y-2">
              <Label htmlFor="place-desc">Description</Label>
              <Textarea
                id="place-desc"
                value={description}
                maxLength={280}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What's it like? Best for?"
              />
            </div>

            <div className="flex min-h-11 items-center justify-between rounded-xl bg-sand px-4">
              <Label htmlFor="place-indoor">Indoor</Label>
              <Switch id="place-indoor" checked={indoor} onCheckedChange={setIndoor} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="place-min">Min group</Label>
                <Input
                  id="place-min"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={minGroup}
                  onChange={(e) => setMinGroup(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="place-max">Max group</Label>
                <Input
                  id="place-max"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder="No limit"
                  value={maxGroup}
                  onChange={(e) => setMaxGroup(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex min-h-11 items-center justify-between rounded-xl bg-sand px-4">
                <Label htmlFor="place-hours">Set opening hours</Label>
                <Switch id="place-hours" checked={hoursOn} onCheckedChange={setHoursOn} />
              </div>
              {!hoursOn && (
                <p className="text-sm text-muted-foreground">
                  Without hours the place counts as always open.
                </p>
              )}
              {hoursOn && (
                <ul className="space-y-2">
                  {days.map((d, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-2">
                      <span className="w-10 text-sm font-medium">{DAY_NAMES[i]}</span>
                      <Switch
                        aria-label={`${DAY_NAMES[i]} open`}
                        checked={d.open}
                        onCheckedChange={(v) =>
                          setDays((prev) => prev.map((x, j) => (j === i ? { ...x, open: v } : x)))
                        }
                      />
                      {d.open ? (
                        <>
                          <Input
                            aria-label={`${DAY_NAMES[i]} opens`}
                            type="time"
                            className="h-11 w-32"
                            value={d.from}
                            onChange={(e) =>
                              setDays((prev) =>
                                prev.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)),
                              )
                            }
                          />
                          <span aria-hidden>–</span>
                          <Input
                            aria-label={`${DAY_NAMES[i]} closes`}
                            type="time"
                            className="h-11 w-32"
                            value={d.to}
                            onChange={(e) =>
                              setDays((prev) =>
                                prev.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)),
                              )
                            }
                          />
                        </>
                      ) : (
                        <span className="text-sm text-muted-foreground">Closed</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <SheetFooter className="flex-row gap-2 p-0 pt-2">
              {place && (
                <Button
                  type="button"
                  variant="outline"
                  className="text-danger"
                  onClick={() => setConfirmDelete(true)}
                  disabled={pending}
                >
                  Delete
                </Button>
              )}
              <Button type="submit" className="flex-1" disabled={pending || !name.trim() || !pos || categories.length === 0}>
                {pending ? "Saving…" : place ? "Save changes" : "Add place"}
              </Button>
            </SheetFooter>
          </form>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {place?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Plans that used this place keep their time but lose the pin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
