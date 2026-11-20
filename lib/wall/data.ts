import "server-only";
import { getSession } from "@/lib/auth";
import { getReactions } from "@/lib/reactions-data";
import { wallBadge } from "@/lib/reactions";
import { signPaths } from "@/lib/signed-media";
import { fmtDateKey } from "@/lib/time";
import type { PieceKind, PieceSize } from "@/lib/wall/layout";

export const WALL_PAGE = 40;

/** One wall piece, ready to draw: signed image URL included, nothing private beyond what the post shows. */
export type WallItem = {
  id: string;
  postId: string;
  kind: PieceKind;
  size: PieceSize;
  tilt: number;
  text: string | null;
  aspect: number | null;
  src: string | null;
  title: string;
  tag: string; // "NOV 14 · THE DISH"
  /** The top reaction and the total, only when the post has at least three. Same on every piece of the post. */
  badge: { emoji: string; total: number } | null;
};

type Row = {
  id: string;
  post_id: string;
  kind: PieceKind;
  text: string | null;
  size: PieceSize;
  tilt: number;
  post_media: { kind: string; width: number | null; height: number | null; storage_path: string; thumb_path: string | null } | null;
  posts: { title: string; happened_on: string; location_text: string | null; hidden: boolean };
};

export function tagFor(happenedOn: string, location: string | null): string {
  const date = fmtDateKey(happenedOn, "MMM d");
  return (location ? `${date} · ${location}` : date).toUpperCase();
}

/** A page of the wall in `sort` order, skipping pieces whose post is hidden. */
export async function getWallPage(offset: number, limit = WALL_PAGE): Promise<{ items: WallItem[]; hasMore: boolean }> {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("wall_pieces")
    .select(
      "id, post_id, kind, text, size, tilt, post_media(kind, width, height, storage_path, thumb_path), posts!inner(title, happened_on, location_text, hidden)",
    )
    .eq("posts.hidden", false)
    .order("sort", { ascending: true })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit); // one extra row tells us whether there is more
  if (error) throw error;

  const rows = (data ?? []) as unknown as Row[];
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);

  const signed = await signPaths(
    page.map((r) => (r.post_media ? (r.post_media.thumb_path ?? (r.post_media.kind === "image" ? r.post_media.storage_path : null)) : null)),
  );

  const reactions = await getReactions([...new Set(page.map((r) => r.post_id))]); // one query for the page

  const items = page.map((r): WallItem => {
    const m = r.post_media;
    const path = m ? (m.thumb_path ?? (m.kind === "image" ? m.storage_path : null)) : null;
    return {
      id: r.id,
      postId: r.post_id,
      kind: r.kind,
      size: r.size,
      tilt: r.tilt,
      text: r.text,
      aspect: m?.width && m?.height ? m.width / m.height : null,
      src: path ? (signed[path] ?? null) : null,
      title: r.posts.title,
      tag: tagFor(r.posts.happened_on, r.posts.location_text),
      badge: wallBadge(reactions.get(r.post_id)!),
    };
  });
  return { items, hasMore };
}
