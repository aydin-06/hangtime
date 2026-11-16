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

// Hand-painted busy times may start any time and run overnight, up to 8 AM the next day (1920).
const dayMinutes = z.object({
  start_min: z.number().int().min(0).max(1410),
  end_min: z.number().int().min(30).max(1920),
});

const daySchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date."),
  busy: z
    .array(dayMinutes.extend({ label: z.string().trim().max(40).nullable().optional() }))
    .max(60),
  skips: z
    .array(
      z
        .object({
          start_min: z.number().int().min(GRID_START_MIN).max(1410),
          end_min: z.number().int().min(510).max(GRID_END_MIN),
        })
        .refine((s) => s.start_min % 30 === 0 && s.end_min % 30 === 0, "Skips sit on 30-minute marks."),
    )
    .max(64),
});

/**
 * Saves one Pacific day's hand-painted busy times and weekly-skips atomically (the
 * `replace_manual_day` SQL function). Imported calendar events are never touched.
 * No revalidation: the grid already shows the result, and other pages load fresh.
 */
export async function saveManualDay(input: z.input<typeof daySchema>) {
  return memberAction(async ({ supabase }) => {
    const d = daySchema.parse(input);
    for (const b of d.busy) {
      if (b.end_min <= b.start_min) throw new Error("The end time has to be after the start.");
    }
    const { error } = await supabase.rpc("replace_manual_day", {
      p_day: d.day,
      p_busy: d.busy,
      p_skips: d.skips,
    });
    if (error) throw error;
  });
}
