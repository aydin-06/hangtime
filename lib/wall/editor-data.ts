import "server-only";
import { getSession } from "@/lib/auth";
import { matchesPost } from "@/lib/curation/excerpt";
import { signPaths } from "@/lib/signed-media";
import { tagFor } from "@/lib/wall/data";
import type { PieceKind, PieceSize } from "@/lib/wall/layout";

/** One wall piece as the editor shows it. `stale` = its text no longer matches its post. */
export type EditorPiece = {
  id: string;
  postId: string;
  postTitle: string;
  postDate: string;
  postHidden: boolean;
  kind: PieceKind;
  size: PieceSize;
  tilt: number;
  text: string | null;
  pinned: boolean;
  source: "auto" | "claude" | "manual";
  aspect: number | null;
  src: string | null;
  tag: string;
  stale: boolean;
};

export type PostChoice = {
  id: string;
  title: string;
  date: string;
  location: string | null;
  description: string;
  hidden: boolean;
  media: { id: string; kind: "image" | "video"; src: string | null }[];
};

type PieceRow = {
  id: string;
  post_id: string;
  kind: PieceKind;
  text: string | null;
  size: PieceSize;
  tilt: number;
  pinned: boolean;
  source: "auto" | "claude" | "manual";
  post_media: { kind: string; width: number | null; height: number | null; storage_path: string; thumb_path: string | null } | null;
  posts: { title: string; body: string; happened_on: string; location_text: string | null; hidden: boolean };
};

/** Every wall piece in order, including pieces of hidden posts (the editor flags them). */
export async function getEditorPieces(): Promise<EditorPiece[]> {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("wall_pieces")
    .select(
      "id, post_id, kind, text, size, tilt, pinned, source, post_media(kind, width, height, storage_path, thumb_path), posts!inner(title, body, happened_on, location_text, hidden)",
    )
    .order("sort", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  const rows = (data ?? []) as unknown as PieceRow[];

  const pathOf = (r: PieceRow) =>
    r.post_media ? (r.post_media.thumb_path ?? (r.post_media.kind === "image" ? r.post_media.storage_path : null)) : null;
  const signed = await signPaths(rows.map(pathOf));

  return rows.map((r): EditorPiece => {
    const path = pathOf(r);
    const isText = r.kind === "note" || r.kind === "caption";
    return {
      id: r.id,
      postId: r.post_id,
      postTitle: r.posts.title,
      postDate: r.posts.happened_on,
      postHidden: r.posts.hidden,
      kind: r.kind,
      size: r.size,
      tilt: r.tilt,
      text: r.text,
      pinned: r.pinned,
      source: r.source,
      aspect: r.post_media?.width && r.post_media?.height ? r.post_media.width / r.post_media.height : null,
      src: path ? (signed[path] ?? null) : null,
      tag: tagFor(r.posts.happened_on, r.posts.location_text),
      stale: isText && !!r.text && !matchesPost(r.text, r.posts.title, r.posts.body ?? ""),
    };
  });
}

/** The most recent posts, with their media, for "Add piece". */
export async function getPostChoices(limit = 60): Promise<PostChoice[]> {
  const { supabase } = await getSession();
  const { data: posts, error } = await supabase
    .from("posts")
    .select("id, title, body, happened_on, location_text, hidden")
    .order("happened_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const list = (posts ?? []) as { id: string; title: string; body: string; happened_on: string; location_text: string | null; hidden: boolean }[];
  if (list.length === 0) return [];

  const { data: media } = await supabase
    .from("post_media")
    .select("id, post_id, kind, storage_path, thumb_path, sort")
    .in("post_id", list.map((p) => p.id))
    .order("sort", { ascending: true });
  const rows = (media ?? []) as { id: string; post_id: string; kind: "image" | "video"; storage_path: string; thumb_path: string | null }[];
  const signed = await signPaths(rows.map((m) => m.thumb_path ?? (m.kind === "image" ? m.storage_path : null)));

  return list.map((p) => ({
    id: p.id,
    title: p.title,
    date: p.happened_on,
    location: p.location_text,
    description: p.body ?? "",
    hidden: p.hidden,
    media: rows
      .filter((m) => m.post_id === p.id)
      .map((m) => ({
        id: m.id,
        kind: m.kind,
        src: signed[m.thumb_path ?? (m.kind === "image" ? m.storage_path : "")] ?? null,
      })),
  }));
}
