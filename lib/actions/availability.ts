"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberAction } from "@/lib/auth";
import { GRID_END_MIN, GRID_START_MIN } from "@/lib/time";

const blockSchema = z
  .object({
    day_of_week: z.number().int().min(0).max(6),
    start_min: z.number().int().min(GRID_START_MIN).max(1410),
    end_min: z.number().int().min(510).max(GRID_END_MIN),
    label: z.string().trim().max(40).nullable().optional(),
  })
  .refine(
    (b) => b.start_min % 30 === 0 && b.end_min % 30 === 0 && b.end_min > b.start_min,
    "Busy blocks must sit on 30-minute marks.",
  );

const saveSchema = z.object({
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  blocks: z.array(blockSchema).max(200),
});

/**
 * Replaces the caller's weekly busy blocks for the given days in one
 * transaction (the `replace_busy_blocks` SQL function).
 */
export async function saveBusyDays(input: z.input<typeof saveSchema>) {
  return memberAction(async ({ supabase }) => {
    const { days, blocks } = saveSchema.parse(input);
    const inDays = blocks.filter((b) => days.includes(b.day_of_week));
    const { error } = await supabase.rpc("replace_busy_blocks", {
      p_days: days,
      p_blocks: inDays,
    });
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

const conflictSchema = z
  .object({
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    label: z.string().trim().max(40).optional(),
  })
  .refine((c) => new Date(c.endsAt) > new Date(c.startsAt), {
    message: "The end time has to be after the start.",
  });

export async function addConflict(input: z.input<typeof conflictSchema>) {
  return memberAction(async ({ supabase, userId }) => {
    const c = conflictSchema.parse(input);
    const { data, error } = await supabase
      .from("conflicts")
      .insert({
        user_id: userId,
        starts_at: c.startsAt,
        ends_at: c.endsAt,
        label: c.label ? c.label : null,
      })
      .select("*")
      .single();
    if (error) throw error;
    revalidatePath("/", "layout");
    return data as {
      id: string;
      user_id: string;
      starts_at: string;
      ends_at: string;
      label: string | null;
    };
  });
}

export async function deleteConflict(id: string) {
  return memberAction(async ({ supabase, userId }) => {
    const { error } = await supabase
      .from("conflicts")
      .delete()
      .eq("id", z.uuid().parse(id))
      .eq("user_id", userId);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}
