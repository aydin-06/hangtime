"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserError, memberAction } from "@/lib/auth";
import { isReactionKey } from "@/lib/reactions";

const refresh = (postId: string) => {
  revalidatePath(`/posts/${postId}`);
  revalidatePath("/"); // the wall's badges
};

function parse(postId: string, key: string) {
  const id = z.uuid().safeParse(postId);
  if (!id.success) throw new UserError("That post doesn't exist.");
  if (!isReactionKey(key)) throw new UserError("That isn't a reaction.");
  return { id: id.data, key };
}

/** Adds one of the five reactions from the caller. Reacting twice with the same one is harmless. */
export async function addReaction(postId: string, key: string) {
  return memberAction(async (ctx) => {
    const v = parse(postId, key);
    const { error } = await ctx.supabase
      .from("post_reactions")
      .upsert({ post_id: v.id, user_id: ctx.userId, reaction: v.key }, { onConflict: "post_id,user_id,reaction", ignoreDuplicates: true });
    if (error) throw error;
    refresh(v.id);
  });
}

/** Takes back the caller's own reaction. Row-level security means nobody can remove someone else's. */
export async function removeReaction(postId: string, key: string) {
  return memberAction(async (ctx) => {
    const v = parse(postId, key);
    const { error } = await ctx.supabase.from("post_reactions").delete().eq("post_id", v.id).eq("user_id", ctx.userId).eq("reaction", v.key);
    if (error) throw error;
    refresh(v.id);
  });
}
