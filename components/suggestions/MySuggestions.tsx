"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { StatusChip } from "@/components/suggestions/StatusChip";
import { Button } from "@/components/ui/button";
import { deleteSuggestion } from "@/lib/actions/suggestions";
import { fmtDateKey, ptDateKey } from "@/lib/time";
import type { Suggestion } from "@/lib/types";

/** The member's own suggestions with their status and any reply. They can delete one while it is New. */
export function MySuggestions({ items }: { items: Suggestion[] }) {
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);

  function remove(id: string) {
    setBusyId(id);
    start(async () => {
      const res = await deleteSuggestion(id);
      setBusyId(null);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Deleted");
    });
  }

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">You haven&apos;t sent any yet.</p>;
  }

  return (
    <ul className="space-y-3">
      {items.map((s) => (
        <li key={s.id} className="card-surface space-y-2 p-4">
          <div className="flex items-center justify-between gap-3">
            <StatusChip status={s.status} seen={!!s.seen_at} />
            <span className="text-xs text-muted-foreground">{fmtDateKey(ptDateKey(new Date(s.created_at)), "MMM d")}</span>
          </div>
          <p className="whitespace-pre-wrap break-words text-[0.9375rem]">{s.body}</p>
          {s.admin_note && (
            <p className="rounded-xl bg-sand px-3 py-2 text-sm">
              <span className="font-semibold">Reply: </span>
              {s.admin_note}
            </p>
          )}
          {s.status === "new" && (
            <Button type="button" variant="ghost" size="sm" className="text-danger" disabled={pending && busyId === s.id} onClick={() => remove(s.id)}>
              <Trash2 /> Delete
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
