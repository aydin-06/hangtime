"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserError, memberAction } from "@/lib/auth";
import { getMediaUsage } from "@/lib/data";
import { LIMITS, checkStorage, pathBelongsToPost } from "@/lib/media/limits";
import { todayKey } from "@/lib/time";

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.")
  .refine((d) => d <= todayKey(), "The date can't be in the future.");

const postSchema = z.object({
  title: z.string().trim().min(1, "Give it a title.").max(80, "Titles can be up to 80 characters."),
  body: z.string().max(4000, "The story can be up to 4,000 characters."),
  happenedOn: dateField,
  locationText: z.string().trim().max(80).nullable().optional(),
  placeId: z.uuid().nullable().optional(),
  planId: z.uuid().nullable().optional(),
  tripId: z.uuid().nullable().optional(),
  people: z.array(z.uuid()).max(60),
});
export type PostInput = z.input<typeof postSchema>;

function row(p: z.output<typeof postSchema>) {
  return {
    title: p.title,
    body: p.body,
    happened_on: p.happenedOn,
    location_text: p.locationText ? p.locationText : null,
    place_id: p.placeId ?? null,
    plan_id: p.planId ?? null,
    trip_id: p.tripId ?? null,
  };
}

/** Step 1 of posting: the text part. Photos and video upload next, from the browser. */
export async function createPost(input: PostInput) {
  return memberAction(async ({ supabase, userId }) => {
    const p = postSchema.parse(input);
    const { data, error } = await supabase
      .from("posts")
      .insert({ ...row(p), created_by: userId })
      .select("id")
      .single();
    if (error) throw error;
    const id = data.id as string;
    if (p.people.length > 0) {
      const { error: peopleError } = await supabase
        .from("post_people")
        .insert(p.people.map((user_id) => ({ post_id: id, user_id })));
      if (peopleError) {
        await supabase.from("posts").delete().eq("id", id);
        throw peopleError;
      }
    }
    revalidatePath("/", "layout");
    return { id };
  });
}

export async function updatePost(id: string, input: PostInput) {
  return memberAction(async ({ supabase }) => {
    const postId = z.uuid().parse(id);
    const p = postSchema.parse(input);
    const { error } = await supabase
      .from("posts")
      .update({ ...row(p), updated_at: new Date().toISOString() })
      .eq("id", postId);
    if (error) throw error;
    await supabase.from("post_people").delete().eq("post_id", postId);
    if (p.people.length > 0) {
      const { error: peopleError } = await supabase
        .from("post_people")
        .insert(p.people.map((user_id) => ({ post_id: postId, user_id })));
      if (peopleError) throw peopleError;
    }
    revalidatePath("/", "layout");
  });
}

const itemSchema = z.object({
  kind: z.enum(["image", "video"]),
  path: z.string().max(200),
  thumbPath: z.string().max(200).nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  durationS: z.number().nonnegative().nullable().optional(),
  bytes: z.number().int().positive(),
});

/** A friendly refusal, before uploading, if the storage cap would be passed. */
export async function checkUploadAllowed(totalBytes: number) {
  return memberAction(async () => {
    const problem = checkStorage(await getMediaUsage(), z.number().nonnegative().parse(totalBytes));
    if (problem) throw new UserError(problem);
  });
}

/**
 * Step 3: after the browser has uploaded files to posts/{post}/, record them. Re-checks every
 * path and limit on the server, then puts the post's cover and caption on the wall (once).
 */
export async function attachMedia(postId: string, items: z.input<typeof itemSchema>[]) {
  return memberAction(async ({ supabase }) => {
    const id = z.uuid().parse(postId);
    const list = z.array(itemSchema).min(1).max(LIMITS.maxItems).parse(items);

    const { data: existing, error: existingError } = await supabase
      .from("post_media")
      .select("kind, sort")
      .eq("post_id", id);
    if (existingError) throw existingError;
    const have = existing ?? [];
    const videos = have.filter((m) => m.kind === "video").length + list.filter((m) => m.kind === "video").length;
    if (have.length + list.length > LIMITS.maxItems) {
      throw new UserError(`A post can have up to ${LIMITS.maxItems} photos and videos.`);
    }
    if (videos > LIMITS.maxVideos) throw new UserError(`A post can have up to ${LIMITS.maxVideos} videos.`);

    for (const m of list) {
      if (!pathBelongsToPost(m.path, id) || (m.thumbPath && !pathBelongsToPost(m.thumbPath, id))) {
        throw new UserError("Those files don't belong to this post.");
      }
      if (m.kind === "video" && (m.bytes > LIMITS.maxVideoBytes || (m.durationS ?? 0) > LIMITS.maxVideoSeconds + 0.5)) {
        throw new UserError("A video is over the size or length limit.");
      }
    }

    const added = list.reduce((s, m) => s + m.bytes, 0);
    const problem = checkStorage(await getMediaUsage(), added);
    if (problem) {
      await supabase.storage.from("media").remove(list.flatMap((m) => [m.path, ...(m.thumbPath ? [m.thumbPath] : [])]));
      throw new UserError(problem);
    }

    const next = have.reduce((mx, m) => Math.max(mx, m.sort as number), -1) + 1;
    const { data, error } = await supabase
      .from("post_media")
      .insert(
        list.map((m, i) => ({
          post_id: id,
          kind: m.kind,
          storage_path: m.path,
          thumb_path: m.thumbPath ?? null,
          width: m.width ?? null,
          height: m.height ?? null,
          duration_s: m.durationS ?? null,
          bytes: m.bytes,
          sort: next + i,
        })),
      )
      .select("id, storage_path");
    if (error) throw error;

    await supabase.rpc("add_default_wall_pieces", { p_post: id }); // once per post; ignored if it already ran
    revalidatePath("/", "layout");
    const byPath = new Map((data ?? []).map((r) => [r.storage_path as string, r.id as string]));
    return { ids: list.map((m) => byPath.get(m.path) ?? "") };
  });
}

/** Removes one photo or video: its files first, then the row (and any wall piece using it). */
export async function deleteMedia(mediaId: string) {
  return memberAction(async ({ supabase }) => {
    const id = z.uuid().parse(mediaId);
    const { data: m } = await supabase.from("post_media").select("storage_path, thumb_path").eq("id", id).maybeSingle();
    if (!m) return;
    const paths = [m.storage_path as string, ...(m.thumb_path ? [m.thumb_path as string] : [])];
    const { error: removeError } = await supabase.storage.from("media").remove(paths);
    if (removeError) throw removeError;
    const { error } = await supabase.from("post_media").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

/** Saves the order of a post's media. The first item is the cover. */
export async function reorderMedia(postId: string, orderedIds: string[]) {
  return memberAction(async ({ supabase }) => {
    const id = z.uuid().parse(postId);
    const ids = z.array(z.uuid()).max(LIMITS.maxItems).parse(orderedIds);
    for (let i = 0; i < ids.length; i++) {
      const { error } = await supabase.from("post_media").update({ sort: i }).eq("id", ids[i]).eq("post_id", id);
      if (error) throw error;
    }
    revalidatePath("/", "layout");
  });
}

/** Deletes a post. Its stored files go first, so nothing is orphaned; then the row. */
export async function deletePost(postId: string) {
  return memberAction(async ({ supabase }) => {
    const id = z.uuid().parse(postId);
    const { data: media } = await supabase.from("post_media").select("storage_path, thumb_path").eq("post_id", id);
    const paths = (media ?? []).flatMap((m) => [m.storage_path as string, ...(m.thumb_path ? [m.thumb_path as string] : [])]);
    if (paths.length > 0) {
      const { error: removeError } = await supabase.storage.from("media").remove(paths);
      if (removeError) throw removeError;
    }
    const { error } = await supabase.from("posts").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

/** Admin only: hide a post from the wall (and from everyone but its author). */
export async function setPostHidden(postId: string, hidden: boolean) {
  return memberAction(async ({ supabase }) => {
    const { error } = await supabase.rpc("set_post_hidden", {
      p_post: z.uuid().parse(postId),
      p_hidden: z.boolean().parse(hidden),
    });
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}
