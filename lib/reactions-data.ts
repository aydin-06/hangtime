import "server-only";
import { getSession } from "@/lib/auth";
import { emptySummary, summarize, type ReactionRow, type ReactionSummary } from "@/lib/reactions";

/**
 * The reactions on a set of posts, in ONE query (never one per post). Returns a summary for every id asked
 * for; a post nobody reacted to gets an empty one. Counts, the viewer's own reactions, and who reacted.
 */
export async function getReactions(postIds: string[]): Promise<Map<string, ReactionSummary>> {
  const out = new Map<string, ReactionSummary>();
  const { supabase, userId } = await getSession();
  if (postIds.length > 0 && userId) {
    const { data, error } = await supabase
      .from("post_reactions")
      .select("post_id, user_id, reaction, created_at")
      .in("post_id", postIds);
    if (error) throw error;
    for (const [id, s] of summarize((data ?? []) as ReactionRow[], userId)) out.set(id, s);
  }
  for (const id of postIds) if (!out.has(id)) out.set(id, emptySummary());
  return out;
}
