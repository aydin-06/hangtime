"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Archive, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { archiveTrip, submitTripChange, withdrawTripChange } from "@/lib/actions/trips";
import { zoneOptions } from "@/lib/timezones";
import { changedFields, type ChangeView } from "@/lib/trip-diff";
import { fmtDateKey } from "@/lib/time";
import type { TripItem, TripItemKind } from "@/lib/types";

const SENT = "Sent to the trip planners for approval.";
const selectClass = "h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Result = { ok: true; data: { status: "approved" | "pending" } } | { ok: false; error: string };
function report(res: Result, onDone: () => void) {
  if (!res.ok) return void toast.error(res.error);
  toast.success(res.data.status === "pending" ? SENT : "Saved");
  onDone();
}

// ---- Items (lodging, itinerary, good to know) -------------------------------------------------------

type Draft = { title: string; location: string; url: string; body: string; startDate: string; startTime: string; endDate: string; endTime: string };
const split = (ts: string | null | undefined): [string, string] => {
  if (!ts) return ["", ""];
  const time = ts.slice(11, 16);
  return [ts.slice(0, 10), time === "00:00" ? "" : time];
};
const draftOf = (item: TripItem | undefined, day: string): Draft => {
  const [startDate, startTime] = split(item?.starts_at);
  const [endDate, endTime] = split(item?.ends_at);
  return { title: item?.title ?? "", location: item?.location ?? "", url: item?.url ?? "", body: item?.body ?? "", startDate: item ? startDate : day, startTime, endDate, endTime };
};
const join = (date: string, time: string) => (date ? `${date}T${time || "00:00"}:00` : null);
const valuesOf = (kind: TripItemKind, d: Draft): Record<string, string | null> => ({
  title: d.title.trim(),
  location: kind === "info" ? null : d.location.trim() || null,
  url: d.url.trim() || null,
  body: d.body.trim() || null,
  starts_at: kind === "info" ? null : join(d.startDate, d.startTime),
  ends_at: kind === "lodging" ? join(d.endDate, d.endTime) : null,
});

const KIND_COPY: Record<TripItemKind, { add: string; title: string; heading: string }> = {
  lodging: { add: "Add a place", title: "Place name", heading: "place to stay" },
  itinerary: { add: "Add to the itinerary", title: "What", heading: "itinerary item" },
  info: { add: "Add a note", title: "Title", heading: "note" },
};

function ItemDialog({ tripId, kind, days, item, onClose }: { tripId: string; kind: TripItemKind; days: string[]; item?: TripItem; onClose: () => void }) {
  const [d, setD] = useState(() => draftOf(item, days[0] ?? ""));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setD({ ...d, [k]: e.target.value });
  const dayChoices = d.startDate && !days.includes(d.startDate) ? [d.startDate, ...days] : days;

  function save(e: React.FormEvent) {
    e.preventDefault();
    const next = valuesOf(kind, d);
    if (!next.title) return void toast.error("Give it a title.");
    start(async () => {
      if (!item) {
        const payload = Object.fromEntries(Object.entries({ kind, ...next }).filter(([, v]) => v !== null)) as Record<string, string>;
        return report(await submitTripChange({ tripId, target: "item", action: "create", payload }), onClose);
      }
      const diff = changedFields(valuesOf(kind, draftOf(item, "")), next);
      if (Object.keys(diff).length === 0) return void (toast.message("Nothing changed."), onClose());
      report(await submitTripChange({ tripId, target: "item", action: "update", itemId: item.id, payload: diff as Record<string, string | null> }), onClose);
    });
  }

  function remove() {
    if (!item) return;
    start(async () => {
      setConfirmDelete(false);
      report(await submitTripChange({ tripId, target: "item", action: "delete", itemId: item.id }), onClose);
    });
  }

  const copy = KIND_COPY[kind];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? `Edit ${copy.heading}` : copy.add}</DialogTitle>
          <DialogDescription>Changes to shared details are checked by a trip planner before they show up for everyone.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="item-title">{copy.title}</Label>
            <Input id="item-title" value={d.title} maxLength={80} onChange={set("title")} required autoFocus />
          </div>

          {kind === "itinerary" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="item-day">Day</Label>
                <select id="item-day" value={d.startDate} onChange={set("startDate")} className={selectClass}>
                  <option value="">No day set</option>
                  {dayChoices.map((day) => (
                    <option key={day} value={day}>
                      {fmtDateKey(day, "EEE, MMM d")}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="item-time">Time (optional)</Label>
                <Input id="item-time" type="time" value={d.startTime} onChange={set("startTime")} />
              </div>
            </div>
          )}

          {kind === "lodging" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="in-date">Check-in</Label>
                  <Input id="in-date" type="date" value={d.startDate} onChange={set("startDate")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="in-time">Check-in time (optional)</Label>
                  <Input id="in-time" type="time" value={d.startTime} onChange={set("startTime")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="out-date">Check-out</Label>
                  <Input id="out-date" type="date" value={d.endDate} onChange={set("endDate")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="out-time">Check-out time (optional)</Label>
                  <Input id="out-time" type="time" value={d.endTime} onChange={set("endTime")} />
                </div>
              </div>
            </>
          )}

          {kind !== "info" && (
            <div className="space-y-2">
              <Label htmlFor="item-location">{kind === "lodging" ? "Address" : "Where (optional)"}</Label>
              <Input id="item-location" value={d.location} maxLength={120} onChange={set("location")} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="item-url">Link (optional)</Label>
            <Input id="item-url" type="url" inputMode="url" value={d.url} maxLength={500} onChange={set("url")} placeholder="https://…" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="item-body">{kind === "info" ? "Details" : "Notes (optional)"}</Label>
            <Textarea id="item-body" value={d.body} maxLength={2000} rows={3} onChange={set("body")} />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="lg" className="flex-1" disabled={pending || !d.title.trim()}>
              {pending ? "Saving…" : item ? "Save changes" : "Add"}
            </Button>
            {item && (
              <Button type="button" size="lg" variant="outline" className="text-danger" onClick={() => setConfirmDelete(true)} disabled={pending}>
                <Trash2 /> Remove
              </Button>
            )}
          </div>
        </form>

        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove &ldquo;{item?.title}&rdquo;?</AlertDialogTitle>
              <AlertDialogDescription>A trip planner will confirm before it disappears for everyone.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={remove}>
                Remove
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

export function AddItemButton({ tripId, kind, days }: { tripId: string; kind: TripItemKind; days: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Plus /> {KIND_COPY[kind].add}
      </Button>
      {open && <ItemDialog tripId={tripId} kind={kind} days={days} onClose={() => setOpen(false)} />}
    </>
  );
}

export function EditItemButton({ tripId, item, days }: { tripId: string; item: TripItem; days: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)} aria-label={`Edit ${item.title}`}>
        <Pencil /> Edit
      </Button>
      {open && <ItemDialog tripId={tripId} kind={item.kind} days={days} item={item} onClose={() => setOpen(false)} />}
    </>
  );
}

// ---- The trip's own details --------------------------------------------------------------------------

type TripValues = { name: string; destination: string | null; start_date: string; end_date: string; timezone: string; summary: string | null };

export function EditTripButton({ tripId, trip }: { tripId: string; trip: TripValues }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ name: trip.name, destination: trip.destination ?? "", start_date: trip.start_date, end_date: trip.end_date, timezone: trip.timezone, summary: trip.summary ?? "" });
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (v.end_date < v.start_date) return void toast.error("The trip can't end before it starts.");
    const diff = changedFields(
      { name: trip.name, destination: trip.destination, start_date: trip.start_date, end_date: trip.end_date, timezone: trip.timezone, summary: trip.summary } as Record<string, string | null>,
      { name: v.name.trim(), destination: v.destination.trim(), start_date: v.start_date, end_date: v.end_date, timezone: v.timezone, summary: v.summary.trim() },
    );
    if (Object.keys(diff).length === 0) return void (toast.message("Nothing changed."), setOpen(false));
    start(async () => report(await submitTripChange({ tripId, target: "trip", action: "update", payload: diff as Record<string, string | null> }), () => setOpen(false)));
  }

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Pencil /> Edit trip details
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit trip details</DialogTitle>
            <DialogDescription>Changes are checked by a trip planner before they show up for everyone.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="trip-name">Name</Label>
              <Input id="trip-name" value={v.name} maxLength={60} onChange={set("name")} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="trip-dest">Destination</Label>
              <Input id="trip-dest" value={v.destination} maxLength={80} onChange={set("destination")} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="trip-start">Starts</Label>
                <Input id="trip-start" type="date" value={v.start_date} onChange={set("start_date")} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="trip-end">Ends</Label>
                <Input id="trip-end" type="date" value={v.end_date} min={v.start_date} onChange={set("end_date")} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="trip-tz">Time zone</Label>
              <select id="trip-tz" value={v.timezone} onChange={set("timezone")} className={selectClass}>
                {zoneOptions(trip.timezone).map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="trip-summary">About</Label>
              <Textarea id="trip-summary" value={v.summary} maxLength={2000} rows={5} onChange={set("summary")} />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={pending || !v.name.trim()}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---- Pending suggestions, shown only to whoever proposed them ------------------------------------

/** A dashed card where the suggestion would land, with a Withdraw button. */
export function PendingCard({ requestId, slug, view }: { requestId: string; slug: string; view: ChangeView }) {
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2 rounded-2xl border-2 border-dashed border-line bg-sand/50 p-3.5" role="status">
      <p className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">Waiting for approval</p>
      <p className="text-sm font-semibold">{view.heading}</p>
      {view.gone ? (
        <p className="text-sm text-muted-foreground">That item no longer exists.</p>
      ) : view.changes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No difference from what the page says now.</p>
      ) : (
        <ul className="space-y-0.5 text-sm">
          {view.changes.map((c) => (
            <li key={c.label}>
              <span className="text-muted-foreground">{c.label}: </span>
              {c.before !== null && <span className="text-muted-foreground line-through">{c.before}</span>}
              {c.before !== null && c.after !== null && " → "}
              {c.after !== null ? <span>{c.after}</span> : c.before !== null ? <span className="text-muted-foreground">removed</span> : null}
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await withdrawTripChange(requestId, slug);
            if (!res.ok) toast.error(res.error);
            else toast.success("Withdrawn");
          })
        }
      >
        <Undo2 /> Withdraw
      </Button>
    </div>
  );
}

// ---- Archive (trip planners) ------------------------------------------------------------------------

export function ArchiveButton({ tripId, archived }: { tripId: string; archived: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  function run() {
    start(async () => {
      const res = await archiveTrip(tripId, !archived);
      setOpen(false);
      if (!res.ok) toast.error(res.error);
      else toast.success(archived ? "Trip restored" : "Trip archived");
    });
  }
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => (archived ? run() : setOpen(true))} disabled={pending}>
        {archived ? <Undo2 /> : <Archive />} {archived ? "Undo archive" : "Archive trip"}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive this trip?</AlertDialogTitle>
            <AlertDialogDescription>It moves to Past trips, leaves the coming-up strip, and becomes read-only for members. You can undo this.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={run} disabled={pending}>
              Archive
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
