"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plane } from "lucide-react";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveTravel, type TravelInput } from "@/lib/actions/trips";
import { LOCAL_TIME_LABEL, describeLeg } from "@/lib/trip-format";
import type { TripTravel, TripTravelMode } from "@/lib/types";

type Person = { id: string; name: string; color: string; avatarUrl?: string | null };

type LegForm = { mode: "" | TripTravelMode; carrier: string; number: string; from_place: string; to_place: string; departs_at: string; arrives_at: string; note: string };
const empty: LegForm = { mode: "", carrier: "", number: "", from_place: "", to_place: "", departs_at: "", arrives_at: "", note: "" };
const toForm = (l?: TripTravel): LegForm =>
  l ? { mode: l.mode, carrier: l.carrier ?? "", number: l.number ?? "", from_place: l.from_place ?? "", to_place: l.to_place ?? "", departs_at: l.departs_at?.slice(0, 16) ?? "", arrives_at: l.arrives_at?.slice(0, 16) ?? "", note: l.note ?? "" } : empty;
const toInput = (f: LegForm) =>
  f.mode
    ? { mode: f.mode, carrier: f.carrier, number: f.number, from_place: f.from_place, to_place: f.to_place, departs_at: f.departs_at || null, arrives_at: f.arrives_at || null, note: f.note }
    : null;

function LegCell({ leg }: { leg: TripTravel | undefined }) {
  if (!leg) return <span className="text-muted-foreground">Not entered yet</span>;
  const v = describeLeg(leg);
  return (
    <span className="block space-y-0.5">
      <span className="block font-semibold">{v.how}</span>
      {v.place && <span className="block text-sm text-muted-foreground">{v.place}</span>}
      {v.when && (
        <span className="block text-sm">
          {v.when} <span className="text-muted-foreground">({LOCAL_TIME_LABEL})</span>
        </span>
      )}
      {v.note && <span className="block text-sm text-muted-foreground">{v.note}</span>}
    </span>
  );
}

function LegFields({ title, direction, value, onChange }: { title: string; direction: "arriving" | "leaving"; value: LegForm; onChange: (v: LegForm) => void }) {
  const set = (k: keyof LegForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...value, [k]: e.target.value });
  const id = (k: string) => `${direction}-${k}`;
  return (
    <fieldset className="space-y-3 rounded-2xl border border-line p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      <div className="space-y-2">
        <Label htmlFor={id("mode")}>How</Label>
        <select id={id("mode")} value={value.mode} onChange={set("mode")} className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">
          <option value="">Not sure yet</option>
          <option value="flight">Flight</option>
          <option value="car">Car</option>
          <option value="other">Other</option>
        </select>
      </div>
      {value.mode && (
        <>
          {value.mode === "flight" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor={id("carrier")}>Airline</Label>
                <Input id={id("carrier")} value={value.carrier} maxLength={40} onChange={set("carrier")} placeholder="United" />
              </div>
              <div className="space-y-2">
                <Label htmlFor={id("number")}>Flight number</Label>
                <Input id={id("number")} value={value.number} maxLength={12} onChange={set("number")} placeholder="1234" />
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor={id("from")}>From</Label>
              <Input id={id("from")} value={value.from_place} maxLength={60} onChange={set("from_place")} placeholder="SFO" />
            </div>
            <div className="space-y-2">
              <Label htmlFor={id("to")}>To</Label>
              <Input id={id("to")} value={value.to_place} maxLength={60} onChange={set("to_place")} placeholder="RNO" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={id("departs")}>Departs ({LOCAL_TIME_LABEL})</Label>
              <Input id={id("departs")} type="datetime-local" value={value.departs_at} onChange={set("departs_at")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={id("arrives")}>Arrives ({LOCAL_TIME_LABEL})</Label>
              <Input id={id("arrives")} type="datetime-local" value={value.arrives_at} onChange={set("arrives_at")} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor={id("note")}>Note</Label>
            <Input id={id("note")} value={value.note} maxLength={200} onChange={set("note")} placeholder={value.mode === "car" ? "Driving, 3 seats free" : "Window seat, landing late"} />
          </div>
        </>
      )}
    </fieldset>
  );
}

/** "Getting there and back": one row per member who is going. Each person edits only their own. */
export function TravelSection({
  tripId,
  people,
  travel,
  meId,
  meGoing,
  readOnly,
}: {
  tripId: string;
  people: Person[]; // members who are going
  travel: TripTravel[];
  meId: string;
  meGoing: boolean;
  readOnly: boolean;
}) {
  const [open, setOpen] = useState(false);
  const mine = travel.filter((t) => t.user_id === meId);
  const [arriving, setArriving] = useState<LegForm>(toForm(mine.find((t) => t.direction === "arriving")));
  const [leaving, setLeaving] = useState<LegForm>(toForm(mine.find((t) => t.direction === "leaving")));
  const [pending, start] = useTransition();

  const legOf = (uid: string, d: "arriving" | "leaving") => travel.find((t) => t.user_id === uid && t.direction === d);

  function save() {
    start(async () => {
      const input: TravelInput = { arriving: toInput(arriving), leaving: toInput(leaving) };
      const res = await saveTravel(tripId, input);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Travel saved");
      setOpen(false);
    });
  }

  const addButton = (p: Person) =>
    p.id === meId && !readOnly ? (
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Plane /> {legOf(p.id, "arriving") || legOf(p.id, "leaving") ? "Edit my travel" : "Add my travel"}
      </Button>
    ) : null;

  return (
    <div className="space-y-3">
      {people.length === 0 ? (
        <p className="rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4 text-sm text-muted-foreground">Nobody is going yet.</p>
      ) : (
        <>
          {/* Phones: one card per person */}
          <ul className="space-y-3 md:hidden">
            {people.map((p) => (
              <li key={p.id} className="space-y-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4">
                <div className="flex items-center gap-2.5">
                  <MemberAvatar name={p.name} color={p.color} size={32} src={p.avatarUrl} />
                  <span className="font-semibold">{p.id === meId ? `${p.name} (you)` : p.name}</span>
                </div>
                <dl className="grid grid-cols-1 gap-3 text-[0.9375rem]">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">Arriving</dt>
                    <dd><LegCell leg={legOf(p.id, "arriving")} /></dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">Leaving</dt>
                    <dd><LegCell leg={legOf(p.id, "leaving")} /></dd>
                  </div>
                </dl>
                {addButton(p)}
              </li>
            ))}
          </ul>

          {/* Wider screens: a table */}
          <div className="hidden overflow-x-auto rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] md:block">
            <table className="w-full text-left text-[0.9375rem]">
              <caption className="sr-only">Who is arriving and leaving, and how</caption>
              <thead className="border-b border-line text-xs uppercase tracking-[0.06em] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Person</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Arriving</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Leaving</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {people.map((p) => (
                  <tr key={p.id} className="align-top">
                    <th scope="row" className="px-4 py-3 font-semibold">
                      <span className="flex items-center gap-2.5">
                        <MemberAvatar name={p.name} color={p.color} size={32} src={p.avatarUrl} />
                        {p.id === meId ? `${p.name} (you)` : p.name}
                      </span>
                      {addButton(p) && <span className="mt-2 block font-normal">{addButton(p)}</span>}
                    </th>
                    <td className="px-4 py-3"><LegCell leg={legOf(p.id, "arriving")} /></td>
                    <td className="px-4 py-3"><LegCell leg={legOf(p.id, "leaving")} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">Travel times are shown as typed, in local time at each end.</p>
      {!meGoing && !readOnly && <p className="text-sm text-muted-foreground">You&apos;re marked as not going, so you&apos;re left out of this table.</p>}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>My travel</DialogTitle>
            <DialogDescription>Everything is optional except how you&apos;re getting there. Times are local time where you are.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <LegFields title="Arriving" direction="arriving" value={arriving} onChange={setArriving} />
            <LegFields title="Leaving" direction="leaving" value={leaving} onChange={setLeaving} />
            <Button type="button" size="lg" className="w-full" onClick={save} disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
