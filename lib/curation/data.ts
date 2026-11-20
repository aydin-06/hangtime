import "server-only";
import { getSession } from "@/lib/auth";
import { PROMPT_POSTS, chooseCurationPosts, type PostSource } from "@/lib/curation/arrange";
import { peopleWhoReacted, topReaction } from "@/lib/reactions";
import { getReactions } from "@/lib/reactions-data";

/** How many of the most recent posts are scored when choosing which ones to send. */
const POOL = 200;

export type CurationPost = PostSource & { paths: Record<string, { storage: string; thumb: string | null }> };

/**
 * The visible posts to arrange, with their media. Hidden posts are never used. When there are more than fit, the
 * ones sent are chosen by score: reactions and recency (see `curationScore`).
 */
export async function getCurationPosts(limit = PROMPT_POSTS): Promise<CurationPost[]> {
  const { supabase } = await getSession();
  const { data: posts, error } = await supabase
    .from("posts")
    .select("id, title, body, happened_on, location_text")
    .eq("hidden", false)
    .order("happened_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(POOL);
  if (error) throw error;
  const all = (posts ?? []) as { id: string; title: string; body: string; happened_on: string; location_text: string | null }[];
  if (all.length === 0) return [];

  // One grouped query for every post in the pool, then pick which ones to send.
  const reactions = await getReactions(all.map((p) => p.id));
  const scored = all.map((p) => {
    const r = reactions.get(p.id)!;
    return { ...p, reactionCount: peopleWhoReacted(r), top: topReaction(r) };
  });
  const list = chooseCurationPosts(scored.map((p) => ({ ...p, reactions: p.reactionCount, date: p.happened_on })), new Date(), limit);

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
      reactions: p.reactionCount,
      topReaction: p.top,
      media: mine.map((m) => ({ id: m.id, kind: m.kind, width: m.width, height: m.height })),
      paths: Object.fromEntries(mine.map((m) => [m.id, { storage: m.storage_path, thumb: m.thumb_path }])),
    };
  });
}
