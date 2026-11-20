"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ExternalLink, Pin, Plus, ThumbsUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { addIdea, deleteIdea, pinIdea, toggleVote } from "@/lib/actions/trips";
import type { TripIdeaView } from "@/lib/data";
import { fmtDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";

const safeUrl = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);

function PinDialog({ idea, days, onClose }: { idea: TripIdeaView; days: string[]; onClose: () => void }) {
  const [day, setDay] = useState(days[0] ?? "");
  const [time, setTime] = useState("");
  const [pending, start] = useTransition();

  function save() {
    start(async () => {
      const res = await pinIdea(idea.id, day, time || null);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Added to the itinerary");
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pin to a day</DialogTitle>
          <DialogDescription>{idea.title} goes into the itinerary. The time is optional and is the trip&apos;s own local time.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="pin-day">Day</Label>
            <select id="pin-day" value={day} onChange={(e) => setDay(e.target.value)} className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">
              {days.map((d) => (
                <option key={d} value={d}>
                  {fmtDateKey(d, "EEEE, MMM d")}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pin-time">Time (optional)</Label>
            <Input id="pin-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <Button type="button" size="lg" className="w-full" onClick={save} disabled={pending || !day}>
            {pending ? "Pinning…" : "Pin it"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Ideas sorted by votes. Anyone adds and votes, instantly. Trip planners can pin one to a day. */
export function IdeasSection({
  tripId,
  ideas,
  names,
  meId,
  isPlanner,
  days,
  readOnly,
}: {
  tripId: string;
  ideas: TripIdeaView[];
  names: Record<string, string>;
  meId: string;
  isPlanner: boolean;
  days: string[];
  readOnly: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const [pinning, setPinning] = useState<TripIdeaView | null>(null);
  const [pending, start] = useTransition();

  function add(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await addIdea(tripId, { title, note, url });
      if (!res.ok) return void toast.error(res.error);
      setTitle("");
      setNote("");
      setUrl("");
      setAdding(false);
      toast.success("Idea added");
    });
  }

  function vote(idea: TripIdeaView) {
    start(async () => {
      const res = await toggleVote(idea.id, !idea.voted);
      if (!res.ok) toast.error(res.error);
    });
  }

  function remove(idea: TripIdeaView) {
    start(async () => {
      const res = await deleteIdea(idea.id);
      if (!res.ok) toast.error(res.error);
    });
  }

  return (
    <div className="space-y-3">
      {ideas.length === 0 ? (
        <p className="rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4 text-sm text-muted-foreground">No ideas yet. What should we do?</p>
      ) : (
        <ul className="space-y-2.5">
          {ideas.map((idea) => {
            const link = safeUrl(idea.url);
            return (
              <li key={idea.id} className="flex gap-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-3.5">
                <button
                  type="button"
                  aria-pressed={idea.voted}
                  aria-label={`${idea.voted ? "Remove your vote for" : "Vote for"} ${idea.title}. ${idea.votes} vote${idea.votes === 1 ? "" : "s"}`}
                  disabled={pending || readOnly}
                  onClick={() => vote(idea)}
                  className={cn(
                    "flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl border text-sm font-semibold transition-colors duration-150 disabled:opacity-60",
                    idea.voted ? "border-cypress bg-cypress text-white" : "border-line bg-surface hover:bg-sand",
                  )}
                >
                  <ThumbsUp className="size-4" aria-hidden />
                  {idea.votes}
                </button>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{idea.title}</p>
                    {idea.planned && <span className="rounded-full bg-sun px-2 py-0.5 text-xs font-semibold">Planned</span>}
                  </div>
                  {idea.note && <p className="whitespace-pre-wrap text-sm leading-snug">{idea.note}</p>}
                  {link && (
                    <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 break-all text-sm font-semibold text-cypress underline-offset-4 hover:underline">
                      <ExternalLink className="size-3.5 shrink-0" aria-hidden /> {link.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 60)}
                    </a>
                  )}
                  <p className="text-xs text-muted-foreground">Suggested by {names[idea.created_by] ?? "someone"}</p>
                  {!readOnly || isPlanner ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {isPlanner && !idea.planned && (
                        <Button type="button" size="sm" variant="outline" onClick={() => setPinning(idea)} disabled={pending}>
                          <Pin /> Pin to a day
                        </Button>
                      )}
                      {(idea.created_by === meId || isPlanner) && (
                        <Button type="button" size="sm" variant="ghost" className="text-danger" onClick={() => remove(idea)} disabled={pending}>
                          <Trash2 /> Delete
                        </Button>
                      )}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!readOnly &&
        (adding ? (
          <form onSubmit={add} className="space-y-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="idea-title">Idea</Label>
              <Input id="idea-title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Sunrise hike, night market…" required autoFocus />
            </div>
            <div className="space-y-2">
              <Label htmlFor="idea-note">Note (optional)</Label>
              <Textarea id="idea-note" value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="idea-url">Link (optional)</Label>
              <Input id="idea-url" type="url" inputMode="url" value={url} maxLength={500} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={pending || !title.trim()}>
                {pending ? "Adding…" : "Add idea"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <Button type="button" variant="outline" onClick={() => setAdding(true)}>
            <Plus /> Add an idea
          </Button>
        ))}

      {pinning && <PinDialog idea={pinning} days={days} onClose={() => setPinning(null)} />}
    </div>
  );
}
