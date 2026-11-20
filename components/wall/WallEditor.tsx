"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, ChevronDown, ChevronUp, ChevronsUp, EyeOff, Loader2, Pencil, Pin, Plus, Shuffle, Sparkles, Trash2 } from "lucide-react";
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
import { AddPieceDialog, EditTextDialog } from "@/components/wall/AddPieceDialog";
import { WallPiece } from "@/components/wall/WallPiece";
import { applyArrangement, arrangeWithClaude, type ArrangeProposal } from "@/lib/actions/curation";
import { removePiece, saveWallOrder, shuffleWallAction, updatePiece } from "@/lib/actions/wall";
import { CLAUDE_UNAVAILABLE } from "@/lib/curation/messages";
import { fmtDateKey } from "@/lib/time";
import type { EditorPiece, PostChoice } from "@/lib/wall/editor-data";
import { layoutWall, type LayoutInput, type PieceSize } from "@/lib/wall/layout";
import { cn } from "@/lib/utils";

const SIZES: { value: PieceSize; label: string; name: string }[] = [
  { value: "s", label: "S", name: "Small" },
  { value: "m", label: "M", name: "Medium" },
  { value: "l", label: "L", name: "Large" },
];

const KIND_LABEL = { photo: "Photo", video: "Video", note: "Note", caption: "Caption" } as const;

/** Live preview: the same layout and pieces as Home, but not clickable. */
function Preview({ pieces, label = "Preview of the wall" }: { pieces: EditorPiece[]; label?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.floor(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Pieces of hidden posts aren't on the real wall, so they aren't in the preview either.
  const visible = useMemo(() => pieces.filter((p) => !p.postHidden), [pieces]);
  const layout = useMemo(() => {
    if (width <= 0) return null;
    const seen = new Set<string>();
    const inputs: LayoutInput[] = visible.map((p) => {
      const tagged = !seen.has(p.postId);
      seen.add(p.postId);
      return { id: p.id, kind: p.kind, size: p.size, tilt: p.tilt, text: p.text, aspect: p.aspect, tagged };
    });
    return layoutWall(inputs, width);
  }, [visible, width]);
  const tagged = useMemo(() => {
    const seen = new Set<string>();
    const out = new Set<string>();
    for (const p of visible) {
      if (!seen.has(p.postId)) {
        seen.add(p.postId);
        out.add(p.id);
      }
    }
    return out;
  }, [visible]);
  const byId = new Map(visible.map((p) => [p.id, p]));

  return (
    <div className="rounded-3xl bg-sand p-4 lg:p-5" role="region" aria-label={label}>
      <div ref={box} inert className="relative w-full" style={{ height: layout?.height ?? 240 }}>
        {layout?.items.map((at) => {
          const p = byId.get(at.id);
          if (!p) return null;
          return (
            <WallPiece
              key={at.id}
              at={at}
              tagged={tagged.has(at.id)}
              item={{ id: p.id, postId: p.postId, kind: p.kind, size: p.size, tilt: p.tilt, text: p.text, aspect: p.aspect, src: p.src, title: p.postTitle, tag: p.tag, badge: null }}
            />
          );
        })}
      </div>
      {visible.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">The wall is empty.</p>}
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex size-11 items-center justify-center rounded-full border transition-colors duration-150 disabled:opacity-40",
        pressed ? "border-cypress bg-cypress text-white" : "border-line bg-surface hover:bg-sand",
      )}
    >
      {children}
    </button>
  );
}

export function WallEditor({ initialPieces, posts }: { initialPieces: EditorPiece[]; posts: PostChoice[] }) {
  const router = useRouter();
  const [pieces, setPieces] = useState(initialPieces);
  const [view, setView] = useState<"pieces" | "preview">("pieces");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [shuffling, setShuffling] = useState(false);
  const [pending, startTransition] = useTransition();
  const [arranging, startArranging] = useTransition();
  const [proposal, setProposal] = useState<ArrangeProposal | null>(null);
  const [proposalView, setProposalView] = useState<"claude" | "current">("claude");
  const [claudeDown, setClaudeDown] = useState(false);
  const tiltTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const timers = tiltTimers.current;
    return () => Object.values(timers).forEach(clearTimeout);
  }, []);

  const postById = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts]);

  /** Optimistic change with a rollback and a message if the server says no. */
  function apply(next: EditorPiece[], save: () => Promise<{ ok: boolean; error?: string }>) {
    const prev = pieces;
    setPieces(next);
    startTransition(async () => {
      const res = await save();
      if (!res.ok) {
        setPieces(prev);
        toast.error(res.error ?? "Couldn't save that.");
      }
    });
  }

  function reorder(next: EditorPiece[]) {
    apply(next, () => saveWallOrder(next.map((p) => ({ id: p.id, tilt: p.tilt }))));
  }

  function move(i: number, to: number) {
    if (to < 0 || to >= pieces.length || to === i) return;
    const next = [...pieces];
    const [p] = next.splice(i, 1);
    next.splice(to, 0, p);
    reorder(next);
  }

  function patch(id: string, change: Partial<Pick<EditorPiece, "size" | "tilt" | "pinned">>) {
    const next = pieces.map((p) => (p.id === id ? { ...p, ...change } : p));
    apply(next, () => updatePiece(id, change));
  }

  function setTilt(id: string, tilt: number) {
    // Move the preview as you drag; save once you stop.
    setPieces((prev) => prev.map((p) => (p.id === id ? { ...p, tilt } : p)));
    clearTimeout(tiltTimers.current[id]);
    tiltTimers.current[id] = setTimeout(() => {
      startTransition(async () => {
        const res = await updatePiece(id, { tilt });
        if (!res.ok) toast.error(res.error);
      });
    }, 400);
  }

  function remove(id: string) {
    startTransition(async () => {
      const res = await removePiece(id);
      setRemoving(null);
      if (!res.ok) return void toast.error(res.error);
      setPieces((prev) => prev.filter((p) => p.id !== id));
      toast.success("Removed from the wall");
    });
  }

  function shuffle() {
    startTransition(async () => {
      const res = await shuffleWallAction();
      setShuffling(false);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Shuffled");
      router.refresh();
    });
  }

  function arrange() {
    setClaudeDown(false);
    startArranging(async () => {
      const res = await arrangeWithClaude();
      if (!res.ok) {
        setClaudeDown(res.error === CLAUDE_UNAVAILABLE);
        return void toast.error(res.error === CLAUDE_UNAVAILABLE ? "Claude is unavailable right now. Shuffle still works." : res.error);
      }
      setProposal(res.data);
      setProposalView("claude");
    });
  }

  function useProposal() {
    if (!proposal) return;
    startTransition(async () => {
      const res = await applyArrangement(proposal.arrangement);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Arrangement saved");
      setProposal(null);
      router.refresh();
    });
  }

  const editingPiece = editing ? pieces.find((p) => p.id === editing) : undefined;
  const staleCount = pieces.filter((p) => p.stale).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={() => setAdding(true)} disabled={pending}>
          <Plus /> Add piece
        </Button>
        <Button type="button" variant="outline" onClick={() => setShuffling(true)} disabled={pending || pieces.length < 2}>
          <Shuffle /> Shuffle
        </Button>
        <Button type="button" variant="outline" onClick={arrange} disabled={pending || arranging || !!proposal}>
          {arranging ? <Loader2 className="animate-spin" /> : <Sparkles />} {arranging ? "Claude is arranging…" : "Let Claude arrange"}
        </Button>
        <span className="text-sm text-muted-foreground">
          {pieces.length} piece{pieces.length === 1 ? "" : "s"}
          {staleCount > 0 && ` · ${staleCount} out of date`}
        </span>
      </div>

      {claudeDown && !proposal && (
        <p role="status" className="rounded-xl bg-sand p-3 text-sm">
          Claude is unavailable right now. <strong>Shuffle</strong> still works: it puts the newest posts first and re-rolls the tilts.
        </p>
      )}

      {proposal && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-cypress/40 bg-surface p-4">
            <p className="font-semibold">Claude&apos;s arrangement</p>
            <p className="text-sm text-muted-foreground">
              {proposal.summary}. Nothing is saved until you use it. Pinned pieces stay where they are.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={useProposal} disabled={pending}>
                {pending ? "Saving…" : "Use this arrangement"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setProposal(null)} disabled={pending}>
                Discard
              </Button>
            </div>
          </div>

          <div className="flex gap-2 lg:hidden" role="group" aria-label="Compare">
            {(["claude", "current"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={proposalView === v}
                onClick={() => setProposalView(v)}
                className={cn(
                  "min-h-11 flex-1 rounded-full border text-sm font-semibold transition-colors duration-150",
                  proposalView === v ? "border-cypress bg-cypress text-white" : "border-line bg-surface hover:bg-sand",
                )}
              >
                {v === "claude" ? "Claude's version" : "Current wall"}
              </button>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <section className={cn("space-y-2", proposalView === "current" && "max-lg:hidden")}>
              <h2 className="text-sm font-semibold text-muted-foreground">Claude&apos;s version</h2>
              <Preview pieces={proposal.preview} label="Preview of Claude's arrangement" />
            </section>
            <section className={cn("space-y-2", proposalView === "claude" && "max-lg:hidden")}>
              <h2 className="text-sm font-semibold text-muted-foreground">Current wall</h2>
              <Preview pieces={pieces} label="Preview of the current wall" />
            </section>
          </div>
        </div>
      )}

      {/* Phones show one pane at a time; large screens show both. */}
      <div className={cn("flex gap-2 lg:hidden", proposal && "hidden")} role="group" aria-label="View">
        {(["pieces", "preview"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={cn(
              "min-h-11 flex-1 rounded-full border text-sm font-semibold capitalize transition-colors duration-150",
              view === v ? "border-cypress bg-cypress text-white" : "border-line bg-surface hover:bg-sand",
            )}
          >
            {v}
          </button>
        ))}
      </div>

      <div className={cn("grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start", proposal && "hidden")}>
        <section aria-label="Pieces" className={cn(view === "preview" && "max-lg:hidden")}>
          {pieces.length === 0 ? (
            <p className="rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-6 text-center text-sm text-muted-foreground">
              Nothing on the wall yet. Add a piece, or post an adventure from Home.
            </p>
          ) : (
            <ol className="space-y-3">
              {pieces.map((p, i) => (
                <li key={p.id} className="space-y-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-3 shadow-[0_1px_2px_rgba(30,42,38,.06)]">
                  <div className="flex items-start gap-3">
                    <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-sand">
                      {p.src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.src} alt="" className="size-full object-cover" loading="lazy" />
                      ) : (
                        <span className="flex size-full items-center justify-center text-xs font-semibold text-muted-foreground">
                          {KIND_LABEL[p.kind]}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-sm font-semibold">{p.postTitle}</p>
                      <p className="text-xs text-muted-foreground">
                        {KIND_LABEL[p.kind]} · {fmtDateKey(p.postDate, "MMM d")}
                      </p>
                      {(p.kind === "note" || p.kind === "caption") && (
                        <p className="text-sm leading-snug">&ldquo;{p.text}&rdquo;</p>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        {p.pinned && <span className="rounded-full bg-sun px-2 py-0.5 text-xs font-semibold">Pinned</span>}
                        {p.stale && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-terracotta-deep px-2 py-0.5 text-xs font-semibold text-white">
                            <AlertTriangle className="size-3" aria-hidden /> Out of date
                          </span>
                        )}
                        {p.postHidden && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-xs font-semibold">
                            <EyeOff className="size-3" aria-hidden /> Post hidden
                          </span>
                        )}
                        {p.source === "claude" && <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-semibold">By Claude</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <IconButton label="Move up" onClick={() => move(i, i - 1)} disabled={i === 0 || pending}>
                      <ChevronUp className="size-5" aria-hidden />
                    </IconButton>
                    <IconButton label="Move down" onClick={() => move(i, i + 1)} disabled={i === pieces.length - 1 || pending}>
                      <ChevronDown className="size-5" aria-hidden />
                    </IconButton>
                    <IconButton label="Move to top" onClick={() => move(i, 0)} disabled={i === 0 || pending}>
                      <ChevronsUp className="size-5" aria-hidden />
                    </IconButton>

                    <div className="flex gap-1" role="group" aria-label="Size">
                      {SIZES.map((s) => (
                        <IconButton key={s.value} label={`${s.name} size`} pressed={p.size === s.value} onClick={() => patch(p.id, { size: s.value })}>
                          <span className="text-sm font-semibold">{s.label}</span>
                        </IconButton>
                      ))}
                    </div>

                    <IconButton label={p.pinned ? "Unpin" : "Pin in place"} pressed={p.pinned} onClick={() => patch(p.id, { pinned: !p.pinned })}>
                      <Pin className="size-5" aria-hidden />
                    </IconButton>
                    {(p.kind === "note" || p.kind === "caption") && (
                      <IconButton label="Change text" onClick={() => setEditing(p.id)}>
                        <Pencil className="size-5" aria-hidden />
                      </IconButton>
                    )}
                    <IconButton label="Remove from the wall" onClick={() => setRemoving(p.id)}>
                      <Trash2 className="size-5 text-danger" aria-hidden />
                    </IconButton>
                  </div>

                  <label className="flex min-h-11 items-center gap-3 text-sm">
                    <span className="w-24 shrink-0 text-muted-foreground">Tilt {p.tilt > 0 ? `+${p.tilt}` : p.tilt}°</span>
                    <input
                      type="range"
                      min={-6}
                      max={6}
                      step={1}
                      value={p.tilt}
                      onChange={(e) => setTilt(p.id, Number(e.target.value))}
                      aria-label={`Tilt for ${p.postTitle}`}
                      className="h-11 w-full accent-cypress"
                    />
                  </label>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-label="Preview" className={cn("lg:sticky lg:top-4", view === "pieces" && "max-lg:hidden")}>
          <Preview pieces={pieces} />
        </section>
      </div>

      <AddPieceDialog open={adding} onOpenChange={setAdding} posts={posts} onAdded={() => router.refresh()} />

      {editingPiece && (editingPiece.kind === "note" || editingPiece.kind === "caption") && (
        <EditTextDialog
          key={editingPiece.id}
          piece={{ id: editingPiece.id, text: editingPiece.text, kind: editingPiece.kind }}
          post={postById.get(editingPiece.postId)}
          onClose={() => setEditing(null)}
          onSaved={(id, text) => setPieces((prev) => prev.map((p) => (p.id === id ? { ...p, text, stale: false } : p)))}
        />
      )}

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this piece?</AlertDialogTitle>
            <AlertDialogDescription>
              It comes off the wall. The post, its photos and its text stay, and you can add the piece back later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={pending} onClick={() => removing && remove(removing)}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={shuffling} onOpenChange={setShuffling}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Shuffle the wall?</AlertDialogTitle>
            <AlertDialogDescription>
              Unpinned pieces are reordered newest post first and get new tilts. Pinned pieces stay exactly where they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={pending} onClick={shuffle}>
              Shuffle
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
