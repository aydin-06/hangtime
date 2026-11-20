"use client";

import { useState } from "react";
import { toast } from "sonner";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { addReaction, removeReaction } from "@/lib/actions/reactions";
import {
  REACTIONS,
  peopleLine,
  peopleWhoReacted,
  reactionButtonLabel,
  reactionInfo,
  toggleReaction,
  type ReactionKey,
  type ReactionSummary,
} from "@/lib/reactions";
import { cn } from "@/lib/utils";

export type ReactionMember = { id: string; name: string; color: string; avatarUrl?: string | null };

/**
 * The five reactions on a post. Tapping toggles one straight away (the save happens behind it, and is put back
 * with a message if it fails). A person can give more than one reaction, each only once. No comments.
 */
export function Reactions({
  postId,
  initial,
  members,
  meId,
  className,
}: {
  postId: string;
  initial: ReactionSummary;
  members: ReactionMember[];
  meId: string;
  className?: string;
}) {
  const [summary, setSummary] = useState(initial);
  const [busy, setBusy] = useState<ReactionKey[]>([]);
  const [popped, setPopped] = useState<ReactionKey | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const byId = new Map(members.map((m) => [m.id, m]));

  async function tap(key: ReactionKey) {
    if (busy.includes(key)) return;
    const adding = !summary.mine.includes(key);
    const before = summary;
    setSummary(toggleReaction(before, meId, key));
    setPopped(adding ? key : null);
    setBusy((b) => [...b, key]);
    try {
      const res = adding ? await addReaction(postId, key) : await removeReaction(postId, key);
      if (!res.ok) throw new Error(res.error);
    } catch (err) {
      setSummary(before);
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't save that. Try again.");
    } finally {
      setBusy((b) => b.filter((k) => k !== key));
    }
  }

  const reacted = peopleWhoReacted(summary);
  const faces = summary.people.slice(0, 3);

  return (
    <div className={cn("space-y-2", className)}>
      <div role="group" aria-label="Reactions" className="flex flex-wrap gap-2">
        {REACTIONS.map((r) => {
          const count = summary.counts[r.key];
          const mine = summary.mine.includes(r.key);
          return (
            <button
              key={r.key}
              type="button"
              aria-pressed={mine}
              aria-label={reactionButtonLabel(r.key, count, mine)}
              onClick={() => void tap(r.key)}
              className={cn(
                "inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border-2 px-3 text-[0.9375rem] font-bold text-ink transition-colors duration-150",
                mine ? "border-cypress bg-[#E7F4F1]" : "border-line bg-surface hover:bg-sand",
              )}
            >
              <span aria-hidden className={cn("text-xl leading-none", popped === r.key && mine && "motion-safe:animate-[reaction-pop_150ms_ease-out]")}>
                {r.emoji}
              </span>
              {count > 0 && <span aria-hidden>{count}</span>}
            </button>
          );
        })}
      </div>

      {reacted === 0 ? (
        <p className="text-sm text-muted-foreground">Be the first to react</p>
      ) : (
        <button
          type="button"
          onClick={() => setListOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full pr-2 text-sm font-semibold text-ink underline-offset-4 hover:underline"
        >
          <span aria-hidden className="flex">
            {faces.map((p, i) => {
              const m = byId.get(p.userId);
              return (
                <span key={p.userId} className={i > 0 ? "-ml-2" : ""}>
                  <MemberAvatar name={m?.name ?? "?"} color={m?.color ?? "#999999"} size={24} src={m?.avatarUrl} ring />
                </span>
              );
            })}
          </span>
          {peopleLine(reacted)}
        </button>
      )}

      <Sheet open={listOpen} onOpenChange={setListOpen}>
        <SheetContent side="bottom" className="max-h-[80dvh] overflow-y-auto rounded-t-3xl border-line bg-paper lg:top-6 lg:data-[side=bottom]:bottom-auto lg:mx-auto lg:w-[calc(100%-3rem)] lg:max-w-md lg:rounded-3xl lg:border">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">{peopleLine(reacted)}</SheetTitle>
            <SheetDescription className="sr-only">Who reacted to this post, and with what.</SheetDescription>
          </SheetHeader>
          <ul className="space-y-1.5 px-4 pb-6">
            {summary.people.map((p) => {
              const m = byId.get(p.userId);
              return (
                <li key={p.userId} className="flex min-h-12 items-center gap-3 rounded-xl border-2 border-line bg-surface px-3 py-1.5">
                  <MemberAvatar name={m?.name ?? "?"} color={m?.color ?? "#999999"} size={28} src={m?.avatarUrl} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{m?.name ?? "Someone"}</span>
                  <span className="flex gap-1 text-xl" aria-label={p.reactions.map((k) => reactionInfo(k).label).join(", ")}>
                    {p.reactions.map((k) => (
                      <span key={k} aria-hidden>
                        {reactionInfo(k).emoji}
                      </span>
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>
    </div>
  );
}
