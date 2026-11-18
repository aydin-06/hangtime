"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberAction } from "@/lib/auth";
import { PLAN_COLOR_KEYS } from "@/lib/colors";
import { MONTH_RE, monthRange, planDays } from "@/lib/month-grid";

const planSchema = z
  .object({
    title: z.string().trim().min(1, "Give the plan a title.").max(80),
    description: z.string().trim().max(500).optional(),
    placeId: z.uuid().nullable().optional(),
    customLocation: z.string().trim().max(80).optional(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    minIn: z.number().int().min(1, "Need at least 1 person.").max(50),
    tripId: z.uuid().nullable().optional(),
    homeUserId: z.uuid().nullable().optional(),
    color: z.enum(PLAN_COLOR_KEYS as [string, ...string[]]).optional(),
  })
  .refine((p) => new Date(p.endsAt) > new Date(p.startsAt), {
    message: "The end time has to be after the start.",
    path: ["endsAt"],
  })
  .refine((p) => !!p.placeId || !!p.customLocation, {
    message: "Pick a place or type a location.",
    path: ["customLocation"],
  });

export type PlanInput = z.input<typeof planSchema>;

function toRow(p: z.output<typeof planSchema>) {
  return {
    title: p.title,
    description: p.description ? p.description : null,
    place_id: p.placeId ?? null,
    custom_location: p.placeId ? null : p.customLocation || null,
    starts_at: new Date(p.startsAt).toISOString(),
    ends_at: new Date(p.endsAt).toISOString(),
    min_in: p.minIn,
    trip_id: p.tripId ?? null,
    home_user_id: p.homeUserId ?? null,
    // Only written when given: a plan from the chatbot, or an old caller, keeps the default (terracotta).
    ...(p.color ? { color: p.color } : {}),
  };
}

/**
 * Creates a plan. The database trigger RSVPs the creator "in" and confirms the
 * plan as soon as enough people are in. Used by the form and by "Post plan" on
 * a chatbot draft (`via: "bot"`).
 */
export async function createPlan(input: PlanInput, via: "manual" | "bot" = "manual") {
  return memberAction(async ({ supabase, userId }) => {
    const row = toRow(planSchema.parse(input));
    const { data, error } = await supabase
      .from("plans")
      .insert({
        ...row,
        created_by: userId,
        created_via: z.enum(["manual", "bot"]).parse(via),
      })
      .select("id")
      .single();
    if (error) throw error;
    revalidatePath("/", "layout");
    return { id: (data as { id: string }).id };
  });
}

export async function updatePlan(id: string, input: PlanInput) {
  return memberAction(async ({ supabase }) => {
    const row = toRow(planSchema.parse(input));
    const { error } = await supabase
      .from("plans")
      .update(row)
      .eq("id", z.uuid().parse(id));
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

export async function cancelPlan(id: string) {
  return memberAction(async ({ supabase }) => {
    const { error } = await supabase
      .from("plans")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", z.uuid().parse(id));
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

export async function setRsvp(planId: string, response: "in" | "maybe" | "out") {
  return memberAction(async ({ supabase, userId }) => {
    const { error } = await supabase.from("plan_rsvps").upsert(
      {
        plan_id: z.uuid().parse(planId),
        user_id: userId,
        response: z.enum(["in", "maybe", "out"]).parse(response),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "plan_id,user_id" },
    );
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

/**
 * For the date picker's dots: one entry per Pacific day in the month that has a plan which isn't cancelled
 * (starting that month), with the colour key of the earliest one.
 */
export async function getPlanDays(month: string) {
  return memberAction(async ({ supabase }) => {
    const m = z.string().regex(MONTH_RE).parse(month);
    const { from, to } = monthRange(m);
    const { data, error } = await supabase
      .from("plans")
      .select("starts_at, color, status")
      .neq("status", "cancelled")
      .gte("starts_at", from.toISOString())
      .lt("starts_at", to.toISOString())
      .order("starts_at", { ascending: true });
    if (error) throw error;
    return planDays((data ?? []) as { starts_at: string; color: string; status: string }[]);
  });
}
