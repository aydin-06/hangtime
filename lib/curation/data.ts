import "server-only";
import { getSession } from "@/lib/auth";
import { PROMPT_POSTS, type PostSource } from "@/lib/curation/arrange";

export type CurationPost = PostSource & { paths: Record<string, { storage: string; thumb: string | null }> };

/** The most recent visible posts with their media, for arranging. Hidden posts are never used. */
export async function getCurationPosts(limit = PROMPT_POSTS): Promise<CurationPost[]> {
  const { supabase } = await getSession();
  const { data: posts, error } = await supabase
    .from("posts")
    .select("id, title, body, happened_on, location_text")
    .eq("hidden", false)
    .order("happened_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const list = (posts ?? []) as { id: string; title: string; body: string; happened_on: string; location_text: string | null }[];
  if (list.length === 0) return [];

  const { data: media, error: mediaError } = await supabase
    .from("post_media")
    .select("id, post_id, kind, width, height, storage_path, thumb_path, sort")
    .in("post_id", list.map((p) => p.id))
    .order("sort", { ascending: true });
  if (mediaError) throw mediaError;
  const rows = (media ?? []) as { id: string; post_id: string; kind: "image" | "video"; width: number | null; height: number | null; storage_path: string; thumb_path: string | null }[];

  return list.map((p) => {
    const mine = rows.filter((m) => m.post_id === p.id);
    return {
      id: p.id,
      title: p.title,
      description: p.body ?? "",
      date: p.happened_on,
      location: p.location_text,
      media: mine.map((m) => ({ id: m.id, kind: m.kind, width: m.width, height: m.height })),
      paths: Object.fromEntries(mine.map((m) => [m.id, { storage: m.storage_path, thumb: m.thumb_path }])),
    };
  });
}
