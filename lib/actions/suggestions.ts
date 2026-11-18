"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserError, memberAction, type MemberContext } from "@/lib/auth";
import { BODY_MAX, BODY_MIN, NOTE_MAX } from "@/lib/suggestions";
import type { SuggestionStatus } from "@/lib/types";

const refresh = () => {
  revalidatePath("/suggestions");
  revalidatePath("/settings/suggestions");
  revalidatePath("/", "layout"); // the dot on "You"
};

function adminOnly(ctx: MemberContext) {
  if (!ctx.profile.is_admin) throw new UserError("Only admins can do that.");
}

const bodySchema = z
  .string()
  .trim()
  .min(BODY_MIN, `Write at least ${BODY_MIN} characters.`)
  .max(BODY_MAX, `Keep it under ${BODY_MAX.toLocaleString()} characters.`);

/** Any member can send an idea. It starts as New with no reply. */
export async function sendSuggestion(body: string) {
  return memberAction(async ({ supabase, userId }) => {
    const { error } = await supabase.from("suggestions").insert({ body: bodySchema.parse(body), created_by: userId });
    if (error) throw error;
    refresh();
  });
}

/** A member can delete their own while it is still New; an admin can delete any. */
export async function deleteSuggestion(id: string) {
  return memberAction(async ({ supabase }) => {
    const { data, error } = await supabase.from("suggestions").delete().eq("id", z.uuid().parse(id)).select("id");
    if (error) throw error;
    if (!data || data.length === 0) throw new UserError("That suggestion can't be deleted any more.");
    refresh();
  });
}

/** Admins: opening the inbox marks every New suggestion as seen (clears the "New" tag and the dot). */
export async function markSuggestionsSeen() {
  return memberAction(async (ctx) => {
    adminOnly(ctx);
    const { error } = await ctx.supabase
      .from("suggestions")
      .update({ seen_at: new Date().toISOString() })
      .eq("status", "new")
      .is("seen_at", null);
    if (error) throw error;
    refresh();
  });
}

const updateSchema = z.object({
  status: z.enum(["new", "planned", "done", "resolved", "declined"]),
  note: z
    .string()
    .trim()
    .max(NOTE_MAX, `Keep the reply under ${NOTE_MAX} characters.`)
    .nullish()
    .transform((v) => (v ? v : null)),
});

/** Admins: set the status and the reply together. Only those two fields can change. */
export async function updateSuggestion(id: string, input: { status: SuggestionStatus; note?: string | null }) {
  return memberAction(async (ctx) => {
    adminOnly(ctx);
    const v = updateSchema.parse(input);
    const { data, error } = await ctx.supabase
      .from("suggestions")
      .update({ status: v.status, admin_note: v.note, updated_at: new Date().toISOString() })
      .eq("id", z.uuid().parse(id))
      .select("id");
    if (error) throw error;
    if (!data || data.length === 0) throw new UserError("That suggestion no longer exists.");
    refresh();
  });
}
