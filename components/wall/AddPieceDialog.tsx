"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Play, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { suggestBlurbs } from "@/lib/actions/curation";
import { addPiece, updatePiece } from "@/lib/actions/wall";
import { CLAUDE_UNAVAILABLE } from "@/lib/curation/messages";
import { firstSentence } from "@/lib/curation/excerpt";
import type { PostChoice } from "@/lib/wall/editor-data";
import { fmtDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";

const MAX = 160;

/**
 * Text for a note or caption, with the helpers the plan asks for: use the title, use the
 * first sentence, or select words in the description by hand. (Claude's "Suggest blurbs" joins
 * these in the next step.)
 */
function TextTools({
  post,
  value,
  onChange,
}: {
  post: PostChoice | undefined;
  value: string;
  onChange: (v: string) => void;
}) {
  const desc = useRef<HTMLParagraphElement>(null);
  const sentence = post ? firstSentence(post.description) : "";
  const [blurbs, setBlurbs] = useState<string[]>([]);
  const [blurbNote, setBlurbNote] = useState<string | null>(null);
  const [suggesting, startSuggesting] = useTransition();

  function suggest() {
    if (!post) return;
    setBlurbNote(null);
    startSuggesting(async () => {
      const res = await suggestBlurbs(post.id);
      if (!res.ok) {
        setBlurbs([]);
        return void setBlurbNote(res.error === CLAUDE_UNAVAILABLE ? "Claude is unavailable right now. Use the first sentence or select words yourself." : res.error);
      }
      setBlurbs(res.data.blurbs);
      if (res.data.fallback) setBlurbNote("Claude is unavailable right now, so this is the first sentence.");
      else if (res.data.blurbs.length === 0) setBlurbNote("Claude didn't find a good passage.");
    });
  }

  function useSelection() {
    const sel = window.getSelection();
    const el = desc.current;
    if (!sel || !el || sel.isCollapsed || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) {
      toast.message("Select some of the description first.");
      return;
    }
    const picked = sel.toString().replace(/\s+/g, " ").trim();
    if (picked) onChange(picked.slice(0, MAX));
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="piece-text">Text on the wall</Label>
        <Textarea id="piece-text" value={value} maxLength={MAX} rows={3} onChange={(e) => onChange(e.target.value)} />
        <p className="text-right text-xs text-muted-foreground">{value.length} / {MAX}</p>
      </div>
      {post && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => onChange(post.title.slice(0, MAX))}>
            Use the title
          </Button>
          {sentence && (
            <Button type="button" size="sm" variant="outline" onClick={() => onChange(sentence)}>
              First sentence
            </Button>
          )}
          {post.description && (
            <Button type="button" size="sm" variant="outline" onClick={useSelection}>
              Use selected text
            </Button>
          )}
          {post.description && (
            <Button type="button" size="sm" variant="outline" onClick={suggest} disabled={suggesting}>
              {suggesting ? <Loader2 className="animate-spin" /> : <Sparkles />} Suggest blurbs
            </Button>
          )}
        </div>
      )}
      {blurbNote && (
        <p role="status" className="text-sm text-muted-foreground">
          {blurbNote}
        </p>
      )}
      {blurbs.length > 0 && (
        <ul className="space-y-2" aria-label="Suggested blurbs">
          {blurbs.map((b) => (
            <li key={b}>
              <button
                type="button"
                onClick={() => onChange(b.slice(0, MAX))}
                className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 py-2 text-left text-sm leading-snug transition-colors duration-150 hover:bg-sand"
              >
                &ldquo;{b}&rdquo;
              </button>
            </li>
          ))}
        </ul>
      )}
      {post?.description && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Description (select words to use them)</p>
          <p ref={desc} className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl bg-sand p-3 text-sm leading-relaxed">
            {post.description}
          </p>
        </div>
      )}
    </div>
  );
}

/** Change the text of an existing note or caption. */
export function EditTextDialog({
  piece,
  post,
  onClose,
  onSaved,
}: {
  piece: { id: string; text: string | null; kind: "note" | "caption" } | null;
  post: PostChoice | undefined;
  onClose: () => void;
  onSaved: (id: string, text: string) => void;
}) {
  const [text, setText] = useState(piece?.text ?? "");
  const [pending, start] = useTransition();
  if (!piece) return null;

  function save() {
    if (!piece) return;
    start(async () => {
      const res = await updatePiece(piece.id, { text });
      if (!res.ok) return void toast.error(res.error);
      onSaved(piece.id, text.trim());
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Change {piece.kind} text</DialogTitle>
          <DialogDescription>Only you and other admins can edit what the wall says.</DialogDescription>
        </DialogHeader>
        <TextTools post={post} value={text} onChange={setText} />
        <Button type="button" size="lg" className="w-full" onClick={save} disabled={pending || !text.trim()}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/** Add a photo, video, note or caption from any recent post, at the top of the wall. */
export function AddPieceDialog({
  open,
  onOpenChange,
  posts,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  posts: PostChoice[];
  onAdded: () => void;
}) {
  const [postId, setPostId] = useState(posts[0]?.id ?? "");
  const [kind, setKind] = useState<"note" | "caption">("caption");
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const post = posts.find((p) => p.id === postId);

  function done() {
    onAdded();
    onOpenChange(false);
    setText("");
  }

  function addMedia(mediaId: string) {
    start(async () => {
      const res = await addPiece({ kind: "media", postId, mediaId });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Added to the top of the wall");
      done();
    });
  }

  function addText() {
    start(async () => {
      const res = await addPiece({ kind, postId, text });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Added to the top of the wall");
      done();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a piece</DialogTitle>
          <DialogDescription>It goes to the top of the wall. You can move it after.</DialogDescription>
        </DialogHeader>

        {posts.length === 0 ? (
          <p className="text-sm text-muted-foreground">There are no posts yet. Add one from Home first.</p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="piece-post">From which post</Label>
              <select
                id="piece-post"
                value={postId}
                onChange={(e) => setPostId(e.target.value)}
                className="h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {posts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {fmtDateKey(p.date, "MMM d")} · {p.title}
                    {p.hidden ? " (hidden)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <Tabs defaultValue={post && post.media.length > 0 ? "media" : "text"}>
              <TabsList className="w-full">
                <TabsTrigger value="media">Photo or video</TabsTrigger>
                <TabsTrigger value="text">Text</TabsTrigger>
              </TabsList>

              <TabsContent value="media" className="pt-3">
                {post && post.media.length > 0 ? (
                  <ul className="grid grid-cols-3 gap-2">
                    {post.media.map((m, i) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => addMedia(m.id)}
                          aria-label={`Add ${m.kind === "video" ? "video" : "photo"} ${i + 1}`}
                          className="relative block aspect-square w-full overflow-hidden rounded-xl border border-line bg-sand transition-transform duration-150 hover:scale-[1.02] disabled:opacity-50"
                        >
                          {m.src ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={m.src} alt="" className="size-full object-cover" />
                          ) : null}
                          {m.kind === "video" && (
                            <span className="absolute inset-0 flex items-center justify-center">
                              <span className="flex size-9 items-center justify-center rounded-full bg-ink/70 text-white">
                                <Play className="size-4 fill-current" aria-hidden />
                              </span>
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">This post has no photos or video.</p>
                )}
              </TabsContent>

              <TabsContent value="text" className="space-y-4 pt-3">
                <div className="flex gap-2" role="group" aria-label="Kind of text">
                  {(["caption", "note"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={kind === k}
                      onClick={() => setKind(k)}
                      className={cn(
                        "min-h-11 flex-1 rounded-full border text-sm font-semibold transition-colors duration-150",
                        kind === k ? "border-cypress bg-cypress text-white" : "border-line bg-surface hover:bg-sand",
                      )}
                    >
                      {k === "caption" ? "Caption (handwriting)" : "Note (sticky)"}
                    </button>
                  ))}
                </div>
                <TextTools post={post} value={text} onChange={setText} />
                <Button type="button" size="lg" className="w-full" onClick={addText} disabled={pending || !text.trim()}>
                  {pending ? "Adding…" : "Add to the wall"}
                </Button>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
