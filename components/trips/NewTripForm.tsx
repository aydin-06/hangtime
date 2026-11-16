"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createTrip } from "@/lib/actions/trips";
import { DEFAULT_TIMEZONE, zoneOptions } from "@/lib/timezones";

export function NewTripForm() {
  const router = useRouter();
  const [v, setV] = useState({ name: "", destination: "", start: "", end: "", timezone: DEFAULT_TIMEZONE, summary: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createTrip(v);
      if (!res.ok) return void setError(res.error);
      toast.success("Trip created");
      router.push(`/trips/${res.data.slug}`);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="space-y-2">
        <Label htmlFor="new-name">Name</Label>
        <Input id="new-name" value={v.name} maxLength={60} onChange={set("name")} placeholder="Spring break" required autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-dest">Destination (optional)</Label>
        <Input id="new-dest" value={v.destination} maxLength={80} onChange={set("destination")} placeholder="Lisbon, Portugal" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="new-start">Starts</Label>
          <Input id="new-start" type="date" value={v.start} onChange={set("start")} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="new-end">Ends</Label>
          <Input id="new-end" type="date" value={v.end} min={v.start} onChange={set("end")} required />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-tz">Time zone</Label>
        <select id="new-tz" value={v.timezone} onChange={set("timezone")} className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">
          {zoneOptions().map((z) => (
            <option key={z.id} value={z.id}>
              {z.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">Itinerary and lodging times use this zone. Pick where the trip is.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-summary">About (optional)</Label>
        <Textarea id="new-summary" value={v.summary} maxLength={2000} rows={5} onChange={set("summary")} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending || !v.name.trim() || !v.start || !v.end}>
        {pending ? "Creating…" : "Create trip"}
      </Button>
    </form>
  );
}
