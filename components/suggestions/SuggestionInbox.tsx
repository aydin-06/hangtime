"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { StatusChip } from "@/components/suggestions/StatusChip";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { deleteSuggestion, updateSuggestion } from "@/lib/actions/suggestions";
import {
  FILTERS,
  FILTER_LABEL,
  NOTE_MAX,
  STATUSES,
  STATUS_LABEL,
  filterSuggestions,
  statusCounts,
  type StatusFilter,
} from "@/lib/suggestions";
import { fmtDateKey, ptDateKey } from "@/lib/time";
import type { Suggestion, SuggestionStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export type InboxItem = Suggestion & { author: string };

/** Admin inbox: filter by status, set a status and a short reply, save, or delete. */
export function SuggestionInbox({ items }: { items: InboxItem[] }) {
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [toDelete, setToDelete] = useState<InboxItem | null>(null);
  const [pending, start] = useTransition();
  const counts = statusCounts(items);
  const shown = filterSuggestions(items, filter);

  function confirmDelete() {
    const target = toDelete;
    if (!target) return;
    start(async () => {
      const res = await deleteSuggestion(target.id);
      setToDelete(null);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Deleted");
    });
  }

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cn(
              "min-h-9 rounded-full px-3.5 text-sm font-semibold transition-colors duration-150",
              filter === f ? "bg-cypress text-white" : "bg-sand text-ink hover:bg-sand/70",
            )}
          >
            {FILTER_LABEL[f]} {counts[f]}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-xl bg-sand px-4 py-6 text-center text-sm text-muted-foreground">
          {items.length === 0 ? "No suggestions yet." : "Nothing in this list."}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((s) => (
            <InboxCard key={`${s.id}-${s.updated_at}`} item={s} onDelete={() => setToDelete(s)} />
          ))}
        </ul>
      )}

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this suggestion?</AlertDialogTitle>
            <AlertDialogDescription>
              It is removed for good, and {toDelete?.author} will no longer see it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete} disabled={pending}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InboxCard({ item, onDelete }: { item: InboxItem; onDelete: () => void }) {
  const [status, setStatus] = useState<SuggestionStatus>(item.status);
  const [note, setNote] = useState(item.admin_note ?? "");
  const [pending, start] = useTransition();
  const dirty = status !== item.status || note.trim() !== (item.admin_note ?? "");
  const id = `s-${item.id}`;

  function save() {
    start(async () => {
      const res = await updateSuggestion(item.id, { status, note });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Saved");
    });
  }

  return (
    <li className="card-surface space-y-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <StatusChip status={item.status} />
          <span className="text-sm font-semibold">{item.author}</span>
        </div>
        <span className="text-xs text-muted-foreground">{fmtDateKey(ptDateKey(new Date(item.created_at)), "MMM d")}</span>
      </div>
      <p className="whitespace-pre-wrap break-words text-[0.9375rem]">{item.body}</p>

      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-status`}>Status</Label>
          <select
            id={`${id}-status`}
            value={status}
            onChange={(e) => setStatus(e.target.value as SuggestionStatus)}
            className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-note`}>Reply (they see this)</Label>
          <Textarea id={`${id}-note`} rows={2} value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} />
          <p className="text-right text-xs text-muted-foreground">
            {note.length} / {NOTE_MAX}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" className="text-danger" onClick={onDelete}>
          <Trash2 /> Delete
        </Button>
        <Button type="button" onClick={save} disabled={!dirty || pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </li>
  );
}
