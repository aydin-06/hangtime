// Pure logic for "Let Claude arrange": what the model is asked, and how its answer is checked.
// The model only suggests. Everything below runs on the server and decides what is kept.
import { z } from "zod";
import { matchesPost } from "@/lib/curation/excerpt";

export const MAX_PIECES = 60;
export const MAX_PIECES_PER_POST = 4;
export const NOTE_MAX = 160;
export const CAPTION_MAX = 60;
export const PROMPT_POSTS = 30;
export const PROMPT_DESCRIPTION_CHARS = 2000;

export type ArrangedPiece = {
  postId: string;
  kind: "photo" | "video" | "note" | "caption";
  mediaId: string | null;
  text: string | null;
  size: "s" | "m" | "l";
  tilt: number;
};

export type PostSource = {
  id: string;
  title: string;
  description: string;
  date: string;
  location: string | null;
  media: { id: string; kind: "image" | "video"; width: number | null; height: number | null }[];
  /** How many different people reacted. Never who. */
  reactions: number;
  /** The reaction with the most votes (its key), or null. Kept for the arranger's own use; not sent to the model. */
  topReaction: string | null;
};

const DAY_MS = 86_400_000;
/** Posts this young get the full recency bonus; it falls to nothing at 90 days. */
export const RECENT_FULL_DAYS = 14;
export const RECENT_ZERO_DAYS = 90;
export const RECENT_BONUS = 10;

/**
 * How likely a post is to make the wall when there are more posts than fit in the prompt: two points for each
 * person who reacted, plus up to 10 for being recent (all 10 for the last 14 days, falling evenly to 0 at 90 days).
 */
export function curationScore(post: Pick<PostSource, "reactions" | "date">, now: Date = new Date()): number {
  const days = (now.getTime() - new Date(`${post.date}T12:00:00Z`).getTime()) / DAY_MS;
  const recency =
    days <= RECENT_FULL_DAYS ? RECENT_BONUS : days >= RECENT_ZERO_DAYS ? 0 : (RECENT_BONUS * (RECENT_ZERO_DAYS - days)) / (RECENT_ZERO_DAYS - RECENT_FULL_DAYS);
  return post.reactions * 2 + recency;
}

/**
 * Picks the posts to send (at most `limit`): the highest scores, ties going to the newest. The chosen posts keep
 * their original (newest-first) order so the prompt reads the same way as before.
 */
export function chooseCurationPosts<T extends Pick<PostSource, "reactions" | "date">>(posts: T[], now: Date = new Date(), limit = PROMPT_POSTS): T[] {
  if (posts.length <= limit) return posts;
  const scored = posts.map((p, i) => ({ p, i, score: curationScore(p, now) }));
  scored.sort((a, b) => b.score - a.score || b.p.date.localeCompare(a.p.date) || a.i - b.i);
  return scored
    .slice(0, limit)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.p);
}

/** What we accept from the model. Deliberately loose, so one bad piece can't discard the rest. */
export const arrangeOutputSchema = z.object({
  pieces: z.array(
    z.object({
      postId: z.string(),
      kind: z.string(),
      mediaId: z.string().nullish(),
      text: z.string().nullish(),
      size: z.string(),
      tilt: z.number(),
    }),
  ),
});

/** The only thing sent to the model: text and media metadata. Never image or video content. */
export function buildArrangePrompt(
  posts: PostSource[],
  pinned: { postId: string; kind: string; mediaId: string | null; text: string | null }[],
): string {
  return JSON.stringify({
    posts: posts.slice(0, PROMPT_POSTS).map((p) => ({
      id: p.id,
      title: p.title,
      date: p.date,
      place: p.location,
      description: p.description.slice(0, PROMPT_DESCRIPTION_CHARS),
      reactions: p.reactions,
      media: p.media.map((m) => ({
        id: m.id,
        kind: m.kind === "video" ? "video" : "photo",
        aspectRatio: m.width && m.height ? Math.round((m.width / m.height) * 100) / 100 : null,
      })),
    })),
    alreadyPinned: pinned.map((p) => ({ postId: p.postId, kind: p.kind, mediaId: p.mediaId, text: p.text })),
  });
}

const SIZES = new Set(["s", "m", "l"]);

/**
 * Keeps only the pieces that are safe to save. A piece is dropped when its post or media doesn't
 * exist (or doesn't belong together), its size or tilt is out of range, or its text is not a
 * verbatim excerpt of that post's title or description. At most 4 pieces per post, 60 in all.
 * `taken` lists media already on pinned pieces, so one photo isn't placed twice.
 */
export function validateArrangement(
  raw: unknown,
  posts: PostSource[],
  taken: string[] = [],
): { pieces: ArrangedPiece[]; dropped: number } {
  const parsed = arrangeOutputSchema.safeParse(raw);
  if (!parsed.success) return { pieces: [], dropped: 0 };

  const byId = new Map(posts.map((p) => [p.id, p]));
  const usedMedia = new Set(taken);
  const perPost = new Map<string, number>();
  const pieces: ArrangedPiece[] = [];
  let dropped = 0;

  for (const r of parsed.data.pieces) {
    const post = byId.get(r.postId);
    const tilt = Math.round(r.tilt);
    const ok =
      !!post &&
      SIZES.has(r.size) &&
      Number.isFinite(r.tilt) &&
      Math.abs(r.tilt) <= 6 &&
      (perPost.get(r.postId) ?? 0) < MAX_PIECES_PER_POST &&
      pieces.length < MAX_PIECES;
    if (!ok || !post) {
      dropped++;
      continue;
    }
    const size = r.size as "s" | "m" | "l";

    if (r.kind === "photo" || r.kind === "video") {
      const media = post.media.find((m) => m.id === r.mediaId);
      const wanted = r.kind === "video" ? "video" : "image";
      if (!media || media.kind !== wanted || usedMedia.has(media.id)) {
        dropped++;
        continue;
      }
      usedMedia.add(media.id);
      pieces.push({ postId: post.id, kind: r.kind, mediaId: media.id, text: null, size, tilt });
    } else if (r.kind === "note" || r.kind === "caption") {
      const text = (r.text ?? "").replace(/\s+/g, " ").trim();
      const limit = r.kind === "note" ? NOTE_MAX : CAPTION_MAX;
      if (!text || text.length > limit || !matchesPost(text, post.title, post.description)) {
        dropped++;
        continue;
      }
      pieces.push({ postId: post.id, kind: r.kind, mediaId: null, text, size, tilt });
    } else {
      dropped++;
      continue;
    }
    perPost.set(post.id, (perPost.get(post.id) ?? 0) + 1);
  }
  return { pieces, dropped };
}

export type MergedSlot<T> = { kind: "pinned"; id: string } | { kind: "new"; piece: T };

/**
 * Builds the final wall order: pinned pieces keep the positions they have now (as far as the new
 * length allows) and the arranged pieces fill every other slot in order.
 */
export function mergePinned<T>(current: { id: string; pinned: boolean }[], arranged: T[]): MergedSlot<T>[] {
  const pinned = current.map((p, index) => ({ ...p, index })).filter((p) => p.pinned);
  const total = pinned.length + arranged.length;
  const slots: (MergedSlot<T> | null)[] = Array(total).fill(null);

  let prev = -1;
  pinned.forEach((p, i) => {
    const remaining = pinned.length - i - 1;
    const slot = Math.min(Math.max(p.index, prev + 1), total - 1 - remaining);
    slots[slot] = { kind: "pinned", id: p.id };
    prev = slot;
  });
  let next = 0;
  for (let i = 0; i < total; i++) {
    if (slots[i] === null) slots[i] = { kind: "new", piece: arranged[next++] };
  }
  return slots as MergedSlot<T>[];
}

/** One-line summary for the preview banner. */
export function describeArrangement(pieces: ArrangedPiece[], dropped: number): string {
  const posts = new Set(pieces.map((p) => p.postId)).size;
  const base = `${pieces.length} piece${pieces.length === 1 ? "" : "s"} from ${posts} post${posts === 1 ? "" : "s"}`;
  return dropped > 0 ? `${base}. ${dropped} suggested piece${dropped === 1 ? " was" : "s were"} left out because the text wasn't an exact excerpt or something didn't match.` : base;
}
