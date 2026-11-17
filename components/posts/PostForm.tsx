"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Loader2, Play, RotateCcw, Sparkles, X } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { rewriteDescription, shortenDescription } from "@/lib/actions/curation";
import { CLAUDE_UNAVAILABLE } from "@/lib/curation/messages";
import {
  attachMedia,
  checkUploadAllowed,
  createPost,
  deleteMedia,
  reorderMedia,
  updatePost,
} from "@/lib/actions/posts";
import {
  ACCEPT,
  LIMITS,
  extFor,
  formatBytes,
  mediaPath,
  thumbPath,
} from "@/lib/media/limits";
import { MediaError, processFile, type Processed } from "@/lib/media/process";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Member = { id: string; name: string; color: string; avatarUrl?: string | null };

type ExistingItem = { key: string; source: "existing"; id: string; kind: "image" | "video"; thumbUrl: string | null };
type NewItem = {
  key: string;
  source: "new";
  processed: Processed;
  previewUrl: string | null;
  status: "queued" | "uploading" | "done" | "failed";
  error?: string;
  attach?: AttachPayload;
  mediaId?: string;
};
type Item = ExistingItem | NewItem;
type AttachPayload = {
  kind: "image" | "video";
  path: string;
  thumbPath: string | null;
  width: number | null;
  height: number | null;
  durationS: number | null;
  bytes: number;
};

export type PostFormInitial = {
  title: string;
  body: string;
  happenedOn: string;
  locationText: string;
  placeId: string | null;
  planId: string | null;
  tripId: string | null;
  people: string[];
};

const uid = () => crypto.randomUUID();

export function PostForm({
  mode,
  postId: initialPostId,
  initial,
  places,
  members,
  existingMedia = [],
  today,
  trips = [],
}: {
  mode: "create" | "edit";
  postId?: string;
  initial: PostFormInitial;
  places: { id: string; name: string }[];
  members: Member[];
  existingMedia?: { id: string; kind: "image" | "video"; thumbUrl: string | null }[];
  today: string;
  /** Every trip, in the order the select should list them (past ones first). */
  trips?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [postId, setPostId] = useState<string | undefined>(initialPostId);
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [date, setDate] = useState(initial.happenedOn);
  const [placeId, setPlaceId] = useState<string | null>(initial.placeId);
  const [locationText, setLocationText] = useState(initial.locationText);
  const [tripId, setTripId] = useState<string | null>(initial.tripId);
  const [people, setPeople] = useState<string[]>(initial.people);
  const [items, setItems] = useState<Item[]>(
    existingMedia.map((m) => ({ key: m.id, source: "existing", id: m.id, kind: m.kind, thumbUrl: m.thumbUrl })),
  );
  const [removed, setRemoved] = useState<string[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [helping, startHelping] = useTransition();
  const [suggestion, setSuggestion] = useState<{ kind: "shorten" | "rewrite"; text: string } | null>(null);
  const [helpError, setHelpError] = useState<string | null>(null);
  const [confirmRewrite, setConfirmRewrite] = useState(false);
  const [picking, setPicking] = useState(false);
  const dragFrom = useRef<number | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    const list = urls.current;
    return () => list.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const counts = useMemo(
    () => ({ videos: items.filter((i) => (i.source === "new" ? i.processed.kind : i.kind) === "video").length, total: items.length }),
    [items],
  );
  const failed = items.filter((i): i is NewItem => i.source === "new" && i.status === "failed");
  const newItems = items.filter((i): i is NewItem => i.source === "new");
  const doneCount = newItems.filter((i) => i.status === "done").length;

  function patch(key: string, change: Partial<NewItem>) {
    setItems((prev) => prev.map((i) => (i.key === key && i.source === "new" ? { ...i, ...change } : i)));
  }

  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setPicking(true);
    const issues: string[] = [];
    let running = { ...counts };
    for (const file of Array.from(files)) {
      try {
        const processed = await processFile(file, running);
        const blob = processed.kind === "image" ? processed.thumb : processed.poster;
        const previewUrl = blob ? URL.createObjectURL(blob) : null;
        if (previewUrl) urls.current.push(previewUrl);
        setItems((prev) => [...prev, { key: uid(), source: "new", processed, previewUrl, status: "queued" }]);
        running = { videos: running.videos + (processed.kind === "video" ? 1 : 0), total: running.total + 1 };
      } catch (e) {
        issues.push(e instanceof MediaError ? e.message : `Couldn't add "${file.name}".`);
      }
    }
    setProblems(issues);
    setPicking(false);
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= items.length || from === to) return;
    setItems((prev) => {
      const next = [...prev];
      const [m] = next.splice(from, 1);
      next.splice(to, 0, m);
      return next;
    });
  }

  function removeItem(i: number) {
    const it = items[i];
    if (it.source === "existing") setRemoved((r) => [...r, it.id]);
    setItems((prev) => prev.filter((_, idx) => idx !== i));
  }

  function togglePerson(id: string) {
    setPeople((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  async function upload(pid: string, it: NewItem): Promise<AttachPayload> {
    const supabase = createClient();
    const id = uid();
    const p = it.processed;
    if (p.kind === "image") {
      const path = mediaPath(pid, id, "jpg");
      const tpath = thumbPath(pid, id);
      const main = await supabase.storage.from("media").upload(path, p.blob, { contentType: "image/jpeg", upsert: false });
      if (main.error) throw new Error(main.error.message);
      const thumb = await supabase.storage.from("media").upload(tpath, p.thumb, { contentType: "image/jpeg", upsert: false });
      if (thumb.error) {
        await supabase.storage.from("media").remove([path]);
        throw new Error(thumb.error.message);
      }
      return { kind: "image", path, thumbPath: tpath, width: p.width, height: p.height, durationS: null, bytes: p.blob.size };
    }
    const path = mediaPath(pid, id, extFor(p.file.type));
    const main = await supabase.storage.from("media").upload(path, p.file, { contentType: p.file.type, upsert: false });
    if (main.error) throw new Error(main.error.message);
    let tpath: string | null = null;
    if (p.poster) {
      const candidate = thumbPath(pid, id);
      const poster = await supabase.storage.from("media").upload(candidate, p.poster, { contentType: "image/jpeg", upsert: false });
      if (!poster.error) tpath = candidate; // a missing poster just means a neutral tile
    }
    return { kind: "video", path, thumbPath: tpath, width: p.width || null, height: p.height || null, durationS: p.durationS, bytes: p.file.size };
  }

  async function save() {
    setError(null);
    setBusy(true);
    try {
      const payload = {
        title,
        body,
        happenedOn: date,
        locationText: locationText.trim() || null,
        placeId,
        planId: initial.planId,
        tripId,
        people,
      };

      // 1. the text part
      let pid = postId;
      if (!pid) {
        const res = await createPost(payload);
        if (!res.ok) return void setError(res.error);
        pid = res.data.id;
        setPostId(pid);
      } else {
        const res = await updatePost(pid, payload);
        if (!res.ok) return void setError(res.error);
      }

      // removals (edit mode)
      for (const id of removed) {
        const res = await deleteMedia(id);
        if (!res.ok) return void setError(res.error);
      }
      setRemoved([]);

      // 2. upload what's new, from this browser straight to storage
      const order = items; // the order the author arranged (controls are locked while saving)
      const pending = order.filter((i): i is NewItem => i.source === "new" && i.status !== "done");
      if (pending.length > 0) {
        const total = pending.reduce((s, i) => s + (i.processed.kind === "image" ? i.processed.blob.size : i.processed.bytes), 0);
        const allowed = await checkUploadAllowed(total);
        if (!allowed.ok) return void setError(allowed.error);
      }
      // uploaded earlier (a previous try) but not yet recorded
      const toAttach: { key: string; attach: AttachPayload }[] = order
        .filter((i): i is NewItem => i.source === "new" && i.status === "done" && !!i.attach && !i.mediaId)
        .map((i) => ({ key: i.key, attach: i.attach! }));
      let failures = 0;
      for (const it of pending) {
        patch(it.key, { status: "uploading", error: undefined });
        try {
          const attach = await upload(pid, it);
          patch(it.key, { status: "done", attach });
          toAttach.push({ key: it.key, attach });
        } catch (e) {
          failures++;
          patch(it.key, { status: "failed", error: e instanceof Error ? e.message : "Upload failed." });
        }
      }

      // 3. record the uploaded files and put the cover on the wall
      const mediaIds = new Map<string, string>();
      if (toAttach.length > 0) {
        const res = await attachMedia(pid, toAttach.map((t) => t.attach));
        if (!res.ok) return void setError(res.error);
        res.data.ids.forEach((mid, idx) => {
          mediaIds.set(toAttach[idx].key, mid);
          patch(toAttach[idx].key, { mediaId: mid });
        });
      }

      // keep the author's order in edit mode (create inserts in order already)
      if (mode === "edit") {
        const ids = order
          .map((i) => (i.source === "existing" ? i.id : (i.mediaId ?? mediaIds.get(i.key))))
          .filter((x): x is string => !!x);
        if (ids.length > 0) await reorderMedia(pid, ids);
      }

      if (failures > 0) {
        toast.error("Some files didn't upload. Your post is saved; retry them or continue without.");
        return;
      }
      toast.success(mode === "create" ? "Posted" : "Saved");
      router.push(`/posts/${pid}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  function askClaude(kind: "shorten" | "rewrite") {
    setHelpError(null);
    setSuggestion(null);
    startHelping(async () => {
      const res = kind === "shorten" ? await shortenDescription(body) : await rewriteDescription(body);
      if (!res.ok) return void setHelpError(res.error === CLAUDE_UNAVAILABLE ? "Claude is unavailable right now. Your text is untouched." : res.error);
      setSuggestion({ kind, text: res.data.suggestion });
    });
  }

  const missingTitle = !title.trim();
  const canSave = !missingTitle && !!date && !busy && !picking;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-6"
      noValidate
    >
      <div className="space-y-2">
        <Label htmlFor="post-title">Title</Label>
        <Input id="post-title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Sunset walk at the Dish" required />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="post-date">When it happened</Label>
          <Input id="post-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="post-place">Where</Label>
          <select
            id="post-place"
            value={placeId ?? ""}
            onChange={(e) => {
              const v = e.target.value || null;
              setPlaceId(v);
              if (v) setLocationText(places.find((p) => p.id === v)?.name ?? "");
            }}
            className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="">Somewhere else (type it)</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {trips.length > 0 && (
        <div className="space-y-2">
          <Label htmlFor="post-trip">Trip (optional)</Label>
          <select
            id="post-trip"
            value={tripId ?? ""}
            onChange={(e) => setTripId(e.target.value || null)}
            className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="">Not about a trip</option>
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {!placeId && (
        <div className="space-y-2">
          <Label htmlFor="post-location" className="sr-only">
            Location
          </Label>
          <Input id="post-location" value={locationText} maxLength={80} onChange={(e) => setLocationText(e.target.value)} placeholder="Lake Lag, Half Moon Bay…" />
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="post-body">Tell the whole story. The wall will show short pieces of it.</Label>
        <Textarea id="post-body" value={body} maxLength={4000} rows={7} onChange={(e) => setBody(e.target.value)} className="min-h-44" />
        <p className="text-right text-xs text-muted-foreground">{body.length} / 4,000</p>

        {body.trim().length >= 20 && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => askClaude("shorten")} disabled={helping || busy}>
              {helping ? <Loader2 className="animate-spin" /> : <Sparkles />} Shorten
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmRewrite(true)} disabled={helping || busy}>
              Rewrite
            </Button>
          </div>
        )}
        {helpError && (
          <p role="alert" className="text-sm text-danger">
            {helpError}
          </p>
        )}
        {suggestion && (
          <div className="space-y-3 rounded-2xl border border-cypress/40 bg-surface p-4" role="status">
            <p className="text-sm font-semibold">
              {suggestion.kind === "shorten" ? "A shorter version, using only your own sentences" : "A rewrite. This changes your wording"}
            </p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{suggestion.text}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setBody(suggestion.text);
                  setSuggestion(null);
                }}
              >
                Use this
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setSuggestion(null)}>
                Keep mine
              </Button>
            </div>
          </div>
        )}
        <AlertDialog open={confirmRewrite} onOpenChange={setConfirmRewrite}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Rewrite with Claude?</AlertDialogTitle>
              <AlertDialogDescription>This changes your wording. Claude will rewrite the description.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setConfirmRewrite(false);
                  askClaude("rewrite");
                }}
              >
                Rewrite
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Who was there</legend>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => {
            const on = people.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                onClick={() => togglePerson(m.id)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full border pl-1.5 pr-4 text-sm font-medium transition-colors duration-150",
                  on ? "border-cypress bg-cypress text-white" : "border-line bg-surface hover:bg-sand",
                )}
              >
                <MemberAvatar name={m.name} color={m.color} size={28} src={m.avatarUrl} />
                {m.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">
          Photos and video <span className="font-normal text-muted-foreground">({counts.total} of {LIMITS.maxItems}, up to {LIMITS.maxVideos} videos)</span>
        </legend>

        {items.length > 0 && (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {items.map((it, i) => {
              const kind = it.source === "new" ? it.processed.kind : it.kind;
              const thumb = it.source === "new" ? it.previewUrl : it.thumbUrl;
              return (
                <li
                  key={it.key}
                  draggable
                  onDragStart={() => (dragFrom.current = i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragFrom.current != null) move(dragFrom.current, i);
                    dragFrom.current = null;
                  }}
                  className="relative aspect-square overflow-hidden rounded-xl border border-line bg-sand"
                >
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb} alt="" className="size-full object-cover" />
                  ) : (
                    <span className="flex size-full items-center justify-center text-muted-foreground">
                      <Play className="size-6" aria-hidden />
                    </span>
                  )}
                  {kind === "video" && thumb && (
                    <span className="absolute left-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-ink/70 text-white">
                      <Play className="size-3.5" aria-hidden />
                    </span>
                  )}
                  {i === 0 && (
                    <span className="absolute bottom-1.5 left-1.5 rounded-full bg-ink/75 px-2 py-0.5 text-[0.6875rem] font-semibold text-white">Cover</span>
                  )}
                  {it.source === "new" && it.status !== "queued" && (
                    <span
                      className={cn(
                        "absolute inset-0 flex items-center justify-center bg-ink/45 text-white",
                        it.status === "done" && "bg-cypress/55",
                        it.status === "failed" && "bg-danger/60",
                      )}
                      role="status"
                      aria-label={it.status}
                    >
                      {it.status === "uploading" && <Loader2 className="size-6 animate-spin" aria-hidden />}
                      {it.status === "done" && <Check className="size-6" aria-hidden />}
                      {it.status === "failed" && <X className="size-6" aria-hidden />}
                    </span>
                  )}
                  <div className="absolute right-1 top-1 flex gap-1">
                    <button type="button" aria-label="Remove" onClick={() => removeItem(i)} disabled={busy} className="flex size-11 items-center justify-center rounded-full bg-surface/90 shadow">
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                  <div className="absolute inset-x-1 bottom-1 flex justify-end gap-1">
                    {i > 0 && (
                      <button type="button" aria-label="Move earlier" disabled={busy} onClick={() => move(i, i - 1)} className="flex size-11 items-center justify-center rounded-full bg-surface/90 shadow disabled:opacity-40">
                        <ArrowLeft className="size-4" aria-hidden />
                      </button>
                    )}
                    {i < items.length - 1 && (
                      <button type="button" aria-label="Move later" disabled={busy} onClick={() => move(i, i + 1)} className="flex size-11 items-center justify-center rounded-full bg-surface/90 shadow disabled:opacity-40">
                        <ArrowRight className="size-4" aria-hidden />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <label
          className={cn(
            "flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-sand/60 px-4 text-sm font-semibold transition-colors duration-150 hover:bg-sand",
            (busy || picking || counts.total >= LIMITS.maxItems) && "pointer-events-none opacity-50",
          )}
        >
          {picking ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ImagePlus className="size-5" aria-hidden />}
          {picking ? "Preparing…" : "Add photos or video"}
          <input
            type="file"
            multiple
            accept={ACCEPT}
            className="sr-only"
            onChange={(e) => {
              void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          Photos are resized to {LIMITS.maxPhotoEdge.toLocaleString()} px. Videos can be up to {formatBytes(LIMITS.maxVideoBytes)} and {LIMITS.maxVideoSeconds} seconds. The first item is the cover; drag or use the arrows to reorder.
        </p>

        {problems.length > 0 && (
          <ul role="alert" className="space-y-1 rounded-xl bg-danger/10 p-3 text-sm text-danger">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </fieldset>

      {busy && newItems.length > 0 && (
        <div className="space-y-1" role="status" aria-live="polite">
          <div className="h-2 overflow-hidden rounded-full bg-sand">
            <div className="h-full rounded-full bg-cypress transition-[width] duration-150" style={{ width: `${(doneCount / newItems.length) * 100}%` }} />
          </div>
          <p className="text-sm text-muted-foreground">
            Uploading {Math.min(doneCount + 1, newItems.length)} of {newItems.length}…
          </p>
        </div>
      )}

      {failed.length > 0 && !busy && (
        <div role="alert" className="space-y-2 rounded-2xl border border-danger/40 bg-danger/5 p-4 text-sm">
          <p className="font-semibold text-danger">{failed.length} file{failed.length === 1 ? "" : "s"} didn&apos;t upload. Your post is saved.</p>
          <ul className="list-disc pl-5">
            {failed.map((f) => (
              <li key={f.key}>
                {f.processed.name}: {f.error}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => void save()}>
              <RotateCcw /> Retry
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => postId && router.push(`/posts/${postId}`)}>
              Continue without them
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={!canSave}>
        {busy ? "Saving…" : mode === "create" ? "Post it" : "Save changes"}
      </Button>
    </form>
  );
}
