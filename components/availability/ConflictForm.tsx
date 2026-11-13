"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarX2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { addConflict, deleteConflict } from "@/lib/actions/availability";
import { addDaysKey, fmtRange, fmtDay, parsePtInput, todayKey, ptDateKey, ptMinutes } from "@/lib/time";
import type { ConflictRow } from "@/lib/types";

function isAllDay(c: ConflictRow) {
  const s = new Date(c.starts_at);
  const e = new Date(c.ends_at);
  return ptMinutes(s) === 480 && ptMinutes(e) === 0 && ptDateKey(new Date(e.getTime() - 1)) === ptDateKey(s);
}

/** One-off conflicts: the list below the grid plus the "Add conflict" form. */
export function ConflictsSection({ initial }: { initial: ConflictRow[] }) {
  const [conflicts, setConflicts] = useState(initial);
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();

  function remove(id: string) {
    const prev = conflicts;
    setConflicts((c) => c.filter((x) => x.id !== id));
    startTransition(async () => {
      const res = await deleteConflict(id);
      if (!res.ok) {
        setConflicts(prev);
        toast.error(res.error);
      }
    });
  }

  return (
    <section aria-labelledby="conflicts-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="conflicts-heading" className="text-xl">
            One-off conflicts
          </h2>
          <p className="text-sm text-muted-foreground">A midterm, a trip, a one-time thing.</p>
        </div>
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus /> Add conflict
        </Button>
      </div>

      {conflicts.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl bg-sand px-4 py-4 text-sm text-muted-foreground">
          <CalendarX2 className="size-5 shrink-0" aria-hidden />
          No upcoming conflicts.
        </div>
      ) : (
        <ul className="space-y-2">
          {conflicts.map((c) => {
            const start = new Date(c.starts_at);
            const end = new Date(c.ends_at);
            return (
              <li key={c.id} className="card-surface flex items-center gap-3 p-3 pl-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {isAllDay(c) ? `${fmtDay(start)} · All day` : fmtRange(start, end)}
                  </p>
                  {c.label && <p className="truncate text-sm text-muted-foreground">{c.label}</p>}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete conflict on ${fmtDay(start)}`}
                  onClick={() => remove(c.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <ConflictSheet
        open={open}
        onOpenChange={setOpen}
        onAdded={(row) =>
          setConflicts((prev) =>
            [...prev, row].sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
          )
        }
      />
    </section>
  );
}

function ConflictSheet({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onAdded: (row: ConflictRow) => void;
}) {
  const [date, setDate] = useState(todayKey());
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("10:00");
  const [label, setLabel] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const startsAt = parsePtInput(date, allDay ? "08:00" : start);
    const endsAt = allDay ? parsePtInput(addDaysKey(date, 1), "00:00") : parsePtInput(date, end);
    if (endsAt <= startsAt) return setError("The end time has to be after the start.");
    startTransition(async () => {
      const res = await addConflict({
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        label: label.trim() || undefined,
      });
      if (!res.ok) return setError(res.error);
      onAdded(res.data);
      toast.success("Conflict added");
      setLabel("");
      onOpenChange(false);
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl border-line bg-surface lg:inset-y-0 lg:right-0 lg:left-auto lg:h-full lg:w-[26rem] lg:max-w-md lg:rounded-none lg:border-l"
      >
        <SheetHeader>
          <SheetTitle className="text-2xl">Add a conflict</SheetTitle>
          <SheetDescription>These times show as busy for that day only.</SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} className="space-y-4 px-4 pb-6">
          <div className="space-y-2">
            <Label htmlFor="c-date">Date</Label>
            <Input id="c-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="flex min-h-11 items-center justify-between rounded-xl bg-sand px-4">
            <Label htmlFor="c-all">All day</Label>
            <Switch id="c-all" checked={allDay} onCheckedChange={setAllDay} />
          </div>
          {!allDay && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="c-start">Starts</Label>
                <Input id="c-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-end">Ends</Label>
                <Input id="c-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} required />
              </div>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="c-label">Label (optional)</Label>
            <Input
              id="c-label"
              value={label}
              maxLength={40}
              placeholder="Midterm, flight home…"
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Adding…" : "Add conflict"}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
