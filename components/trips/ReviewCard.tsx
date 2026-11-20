"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { reviewTripChange } from "@/lib/actions/trips";
import type { ChangeView } from "@/lib/trip-diff";

/** One pending suggestion: who, when, what changes (now vs proposed), and Approve or Reject. */
export function ReviewCard({ requestId, proposer, when, view }: { requestId: string; proposer: string; when: string; view: ChangeView }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [done, setDone] = useState<"approved" | "rejected" | null>(null);
  const [pending, start] = useTransition();

  function review(approve: boolean) {
    start(async () => {
      const res = await reviewTripChange(requestId, approve, approve ? undefined : note);
      if (!res.ok) return void toast.error(res.error);
      setDone(res.data.result);
      toast.success(res.data.result === "approved" ? "Approved" : "Rejected");
    });
  }

  if (done) {
    return (
      <li className="rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] px-4 py-3 text-sm text-muted-foreground" role="status">
        <span className={done === "approved" ? "font-semibold text-cypress" : "font-semibold text-danger"}>{done === "approved" ? "Approved" : "Rejected"}</span> · {view.heading}
      </li>
    );
  }

  return (
    <li className="space-y-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4">
      <div className="space-y-0.5">
        <p className="font-semibold">{view.heading}</p>
        <p className="text-xs text-muted-foreground">
          Suggested by {proposer} · {when}
        </p>
      </div>

      {view.gone ? (
        <p className="text-sm text-muted-foreground">That item no longer exists. This will be rejected automatically.</p>
      ) : view.changes.length === 0 ? (
        <p className="text-sm text-muted-foreground">This matches what the page already says.</p>
      ) : (
        <dl className="space-y-2.5">
          {view.changes.map((c) => (
            <div key={c.label} className="grid gap-1 sm:grid-cols-[7rem_1fr_1fr] sm:gap-3">
              <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground sm:pt-0.5">{c.label}</dt>
              {view.kind === "create" ? (
                <dd className="text-sm sm:col-span-2">{c.after}</dd>
              ) : view.kind === "delete" ? (
                <dd className="text-sm sm:col-span-2">{c.before}</dd>
              ) : (
                <>
                  <dd className="rounded-lg bg-sand px-2.5 py-1.5 text-sm">
                    <span className="mr-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground sm:hidden">Now</span>
                    {c.before ?? <span className="text-muted-foreground">(empty)</span>}
                  </dd>
                  <dd className="rounded-lg bg-cypress/10 px-2.5 py-1.5 text-sm">
                    <span className="mr-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground sm:hidden">Proposed</span>
                    {c.after ?? <span className="text-muted-foreground">(removed)</span>}
                  </dd>
                </>
              )}
            </div>
          ))}
        </dl>
      )}

      {rejecting ? (
        <div className="space-y-2">
          <Label htmlFor={`note-${requestId}`}>A short note for them (optional)</Label>
          <Input id={`note-${requestId}`} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="We already booked somewhere else" />
          <div className="flex gap-2">
            <Button type="button" variant="destructive" onClick={() => review(false)} disabled={pending}>
              {pending ? "Rejecting…" : "Reject"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setRejecting(false)} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button type="button" onClick={() => review(true)} disabled={pending || view.gone}>
            <Check /> Approve
          </Button>
          <Button type="button" variant="outline" onClick={() => setRejecting(true)} disabled={pending}>
            <X /> Reject
          </Button>
        </div>
      )}
    </li>
  );
}
