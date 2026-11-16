"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserError, memberAction, type MemberContext } from "@/lib/auth";
import {
  ARRANGE_SYSTEM_PROMPT,
  BLURB_SYSTEM_PROMPT,
  REWRITE_SYSTEM_PROMPT,
  SHORTEN_SYSTEM_PROMPT,
} from "@/lib/curation/prompts";
import {
  arrangeOutputSchema,
  buildArrangePrompt,
  describeArrangement,
  mergePinned,
  validateArrangement,
  type ArrangedPiece,
} from "@/lib/curation/arrange";
import { getCurationPosts, type CurationPost } from "@/lib/curation/data";
import { matchesPost, firstSentence } from "@/lib/curation/excerpt";
import { generatePlain, generateStructured } from "@/lib/curation/generate";
import { CLAUDE_UNAVAILABLE } from "@/lib/curation/messages";
import { startCuration } from "@/lib/curation/model";
import { isSentenceSubset } from "@/lib/curation/sentences";
import { signPaths } from "@/lib/signed-media";
import { getEditorPieces, type EditorPiece } from "@/lib/wall/editor-data";
import { tagFor } from "@/lib/wall/data";

function adminOnly(ctx: MemberContext) {
  if (!ctx.profile.is_admin) throw new UserError("Only admins can do that.");
}

const arrangedSchema = z.array(
  z.object({
    postId: z.string(),
    kind: z.string(),
    mediaId: z.string().nullable(),
    text: z.string().nullable(),
    size: z.string(),
    tilt: z.number(),
  }),
);

export type ArrangeProposal = {
  preview: EditorPiece[]; // the whole wall as it would look, in order
  arrangement: ArrangedPiece[]; // what to save if the admin confirms
  summary: string;
};

/** Turns validated pieces plus the current pinned pieces into the full preview order. */
async function buildPreview(posts: CurationPost[], pieces: ArrangedPiece[], current: EditorPiece[]): Promise<EditorPiece[]> {
  const byPost = new Map(posts.map((p) => [p.id, p]));
  const merged = mergePinned(current, pieces);
  const currentById = new Map(current.map((p) => [p.id, p]));

  const mediaPath = (piece: ArrangedPiece) => {
    const post = byPost.get(piece.postId);
    const paths = piece.mediaId ? post?.paths[piece.mediaId] : undefined;
    const media = post?.media.find((m) => m.id === piece.mediaId);
    return paths ? (paths.thumb ?? (media?.kind === "image" ? paths.storage : null)) : null;
  };
  const signed = await signPaths(merged.map((s) => (s.kind === "new" ? mediaPath(s.piece) : null)));

  return merged.map((slot, i): EditorPiece => {
    if (slot.kind === "pinned") return currentById.get(slot.id)!;
    const piece = slot.piece;
    const post = byPost.get(piece.postId)!;
    const media = post.media.find((m) => m.id === piece.mediaId);
    const path = mediaPath(piece);
    return {
      id: `new-${i}`,
      postId: post.id,
      postTitle: post.title,
      postDate: post.date,
      postHidden: false,
      kind: piece.kind,
      size: piece.size,
      tilt: piece.tilt,
      text: piece.text,
      pinned: false,
      source: "claude",
      aspect: media?.width && media?.height ? media.width / media.height : null,
      src: path ? (signed[path] ?? null) : null,
      tag: tagFor(post.date, post.location),
      stale: false,
    };
  });
}

/** "Let Claude arrange" (admins). Returns a preview. Nothing is saved until applyArrangement. */
export async function arrangeWithClaude() {
  return memberAction<ArrangeProposal>(async (ctx) => {
    adminOnly(ctx);
    const model = await startCuration(ctx);

    const [posts, current] = await Promise.all([getCurationPosts(), getEditorPieces()]);
    if (posts.length === 0) throw new UserError("There are no posts to arrange yet.");
    const pinned = current.filter((p) => p.pinned);

    const raw = await generateStructured({
      model,
      instructions: ARRANGE_SYSTEM_PROMPT,
      prompt: buildArrangePrompt(
        posts,
        pinned.map((p) => ({ postId: p.postId, kind: p.kind, mediaId: null, text: p.text })),
      ),
      schema: arrangeOutputSchema,
    });
    if (!raw) throw new UserError(CLAUDE_UNAVAILABLE);

    const { pieces, dropped } = validateArrangement(raw, posts);
    if (pieces.length === 0) throw new UserError("Claude didn't return anything usable. Try Shuffle instead.");

    return { preview: await buildPreview(posts, pieces, current), arrangement: pieces, summary: describeArrangement(pieces, dropped) };
  });
}

/**
 * Saves a confirmed arrangement. The browser sends back what it was shown, but nothing is trusted:
 * it is validated again against the database, then replaces every unpinned piece in one
 * transaction with source = 'claude'. Pinned pieces keep their positions.
 */
export async function applyArrangement(arrangement: ArrangedPiece[]) {
  return memberAction(async (ctx) => {
    adminOnly(ctx);
    const submitted = arrangedSchema.max(60).parse(arrangement);
    const [posts, current] = await Promise.all([getCurationPosts(), getEditorPieces()]);
    const { pieces } = validateArrangement({ pieces: submitted }, posts);
    if (pieces.length === 0) throw new UserError("That arrangement is no longer valid. Ask Claude again.");

    const items = mergePinned(current, pieces).map((slot) =>
      slot.kind === "pinned"
        ? { id: slot.id }
        : { post_id: slot.piece.postId, kind: slot.piece.kind, media_id: slot.piece.mediaId, text: slot.piece.text, size: slot.piece.size, tilt: slot.piece.tilt },
    );
    const { data, error } = await ctx.supabase.rpc("apply_wall_arrangement", { p_items: items, p_source: "claude" });
    if (error) throw error;
    revalidatePath("/");
    revalidatePath("/wall/edit");
    return { saved: data as number };
  });
}

const blurbsSchema = z.object({ blurbs: z.array(z.string()) });

/** Up to four excerpts of a post's description, each checked with the abbreviate-only rule. */
export async function suggestBlurbs(postId: string) {
  return memberAction<{ blurbs: string[]; fallback: boolean }>(async (ctx) => {
    adminOnly(ctx);
    const id = z.uuid().parse(postId);
    const { data: post } = await ctx.supabase.from("posts").select("title, body").eq("id", id).maybeSingle();
    if (!post) throw new UserError("That post doesn't exist.");
    const description = (post.body as string) ?? "";
    if (description.trim().split(/\s+/).length < 5) throw new UserError("This post has no description to pull from.");

    const fallback = () => {
      const s = firstSentence(description);
      return { blurbs: s ? [s] : [], fallback: true };
    };
    const model = await startCuration(ctx).catch((e) => {
      if (e instanceof UserError && e.message === CLAUDE_UNAVAILABLE) return null;
      throw e;
    });
    if (!model) return fallback();

    const raw = await generateStructured({
      model,
      instructions: BLURB_SYSTEM_PROMPT,
      prompt: JSON.stringify({ title: post.title, description: description.slice(0, 4000) }),
      schema: blurbsSchema,
    });
    const valid = [...new Set((raw?.blurbs ?? []).map((b) => b.replace(/\s+/g, " ").trim()))]
      .filter((b) => b.length > 0 && b.length <= 140 && matchesPost(b, post.title as string, description))
      .slice(0, 4);
    return valid.length > 0 ? { blurbs: valid, fallback: false } : fallback();
  });
}

const textSchema = z.string().trim().min(20, "Write a bit more first.").max(4000);

/** "Shorten" (post form): only the author's own sentences, in order. A suggestion, never applied. */
export async function shortenDescription(text: string) {
  return memberAction<{ suggestion: string }>(async (ctx) => {
    const original = textSchema.parse(text);
    const model = await startCuration(ctx);
    const out = await generatePlain({ model, instructions: SHORTEN_SYSTEM_PROMPT, prompt: original });
    if (!out) throw new UserError(CLAUDE_UNAVAILABLE);
    if (!isSentenceSubset(out, original)) {
      throw new UserError("Claude's shorter version changed your wording, so it was thrown away. Try again.");
    }
    return { suggestion: out };
  });
}

/** "Rewrite" (post form): the only place Claude may change wording. Still only a suggestion. */
export async function rewriteDescription(text: string) {
  return memberAction<{ suggestion: string }>(async (ctx) => {
    const original = textSchema.parse(text);
    const model = await startCuration(ctx);
    const out = await generatePlain({ model, instructions: REWRITE_SYSTEM_PROMPT, prompt: original });
    if (!out) throw new UserError(CLAUDE_UNAVAILABLE);
    return { suggestion: out.slice(0, 4000) };
  });
}
