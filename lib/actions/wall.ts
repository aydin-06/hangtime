"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserError, memberAction, type MemberContext } from "@/lib/auth";
import { shuffleWall } from "@/lib/wall/shuffle";
import { getWallPage } from "@/lib/wall/data";

/** "Show older" on Home: the next page of the wall. */
export async function loadWall(offset: number) {
  return memberAction(async () => {
    return getWallPage(z.number().int().min(0).max(5000).parse(offset));
  });
}

// ---- Wall editor (admins only) --------------------------------------------------------------

function adminOnly(ctx: MemberContext) {
  if (!ctx.profile.is_admin) throw new UserError("Only admins can do that.");
}
/** Home always refreshes. The editor page itself only refreshes when the set of pieces changes;
 *  small edits update it locally, so thumbnails don't reload on every tap. */
const refresh = (editorToo = false) => {
  revalidatePath("/");
  if (editorToo) revalidatePath("/wall/edit");
};

const sizeSchema = z.enum(["s", "m", "l"]);
const tiltSchema = z.number().int().min(-6).max(6);
const textSchema = z.string().trim().min(1, "Write something first.").max(160, "Wall text can be up to 160 characters.");

/** Saves the whole wall order (and optionally tilts) in one call. */
export async function saveWallOrder(items: { id: string; tilt?: number }[]) {
  return memberAction(async (ctx) => {
    adminOnly(ctx);
    const list = z
      .array(z.object({ id: z.uuid(), tilt: tiltSchema.optional() }))
      .max(500)
      .parse(items);
    const { error } = await ctx.supabase.rpc("reorder_wall", { p_items: list });
    if (error) throw error;
    refresh();
  });
}

export async function updatePiece(
  id: string,
  patch: { size?: "s" | "m" | "l"; tilt?: number; pinned?: boolean; text?: string },
) {
  return memberAction(async (ctx) => {
    adminOnly(ctx);
    const pieceId = z.uuid().parse(id);
    const p = z
      .object({ size: sizeSchema.optional(), tilt: tiltSchema.optional(), pinned: z.boolean().optional(), text: textSchema.optional() })
      .strict()
      .parse(patch);
    if (p.text !== undefined) {
      const { data: piece } = await ctx.supabase.from("wall_pieces").select("kind").eq("id", pieceId).maybeSingle();
      if (!piece || (piece.kind !== "note" && piece.kind !== "caption")) {
        throw new UserError("Only notes and captions have text.");
      }
    }
    const { error } = await ctx.supabase
      .from("wall_pieces")
      .update({ ...p, ...(p.text !== undefined ? { source: "manual" } : {}) })
      .eq("id", pieceId);
    if (error) throw error;
    refresh();
  });
}

export async function removePiece(id: string) {
  return memberAction(async (ctx) => {
    adminOnly(ctx);
    const { error } = await ctx.supabase.from("wall_pieces").delete().eq("id", z.uuid().parse(id));
    if (error) throw error;
    refresh(true);
  });
}

const addSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("media"), postId: z.uuid(), mediaId: z.uuid() }),
  z.object({ kind: z.enum(["note", "caption"]), postId: z.uuid(), text: textSchema }),
]);

/** Adds a piece at the top of the wall: a photo or video from a post, or a note or caption. */
export async function addPiece(input: z.input<typeof addSchema>) {
  return memberAction(async (ctx) => {
    adminOnly(ctx);
    const p = addSchema.parse(input);
    const { supabase } = ctx;

    const { data: top } = await supabase.from("wall_pieces").select("sort").order("sort", { ascending: true }).limit(1);
    const sort = ((top?.[0]?.sort as number | undefined) ?? 0) - 1;
    const tilt = Math.floor(Math.random() * 9) - 4;

    let row: Record<string, unknown>;
    if (p.kind === "media") {
      const { data: m } = await supabase.from("post_media").select("id, kind, post_id").eq("id", p.mediaId).maybeSingle();
      if (!m || m.post_id !== p.postId) throw new UserError("That photo isn't part of this post.");
      row = { post_id: p.postId, kind: m.kind === "video" ? "video" : "photo", media_id: m.id };
    } else {
      const { data: post } = await supabase.from("posts").select("id").eq("id", p.postId).maybeSingle();
      if (!post) throw new UserError("That post doesn't exist.");
      row = { post_id: p.postId, kind: p.kind, text: p.text };
    }
    const { data, error } = await supabase
      .from("wall_pieces")
      .insert({ ...row, size: "m", tilt, sort, source: "manual" })
      .select("id")
      .single();
    if (error) throw error;
    refresh(true);
    return { id: data.id as string };
  });
}

/** Shuffle: unpinned pieces newest first, tilts re-rolled, pinned pieces stay put. */
export async function shuffleWallAction() {
  return memberAction(async (ctx) => {
    adminOnly(ctx);
    const { data, error } = await ctx.supabase
      .from("wall_pieces")
      .select("id, kind, tilt, pinned, posts!inner(happened_on)")
      .order("sort", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    const rows = (data ?? []) as unknown as { id: string; kind: "photo" | "video" | "note" | "caption"; tilt: number; pinned: boolean; posts: { happened_on: string } }[];
    const order = shuffleWall(rows.map((r) => ({ id: r.id, kind: r.kind, tilt: r.tilt, pinned: r.pinned, happenedOn: r.posts.happened_on })));
    const { error: rpcError } = await ctx.supabase.rpc("reorder_wall", { p_items: order });
    if (rpcError) throw rpcError;
    refresh(true);
  });
}
