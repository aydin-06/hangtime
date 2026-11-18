"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberAction } from "@/lib/auth";
import { PLAN_COLOR_KEYS } from "@/lib/colors";
import { MONTH_RE, monthRange, planDays } from "@/lib/month-grid";
import { categoriesSchema } from "@/lib/place-schema";
import { mayDeleteOnUndo, needsPlacePrompt, placeNear } from "@/lib/plan-place";
import type { Place } from "@/lib/types";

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

// ---------------------------------------------------------------------------------------------------
// New places from confirmed plans. Each action checks that the caller made the plan and that the plan still
// meets the conditions for the prompt (confirmed, typed-in location, no place or home yet, not dismissed).
// ---------------------------------------------------------------------------------------------------

type PromptPlan = {
  id: string;
  created_by: string;
  status: string;
  place_id: string | null;
  home_user_id: string | null;
  custom_location: string | null;
  place_prompt_done_at: string | null;
};

async function loadPromptPlan(supabase: Parameters<Parameters<typeof memberAction>[0]>[0]["supabase"], planId: string, userId: string) {
  const { data, error } = await supabase
    .from("plans")
    .select("id, created_by, status, place_id, home_user_id, custom_location, place_prompt_done_at")
    .eq("id", z.uuid().parse(planId))
    .maybeSingle();
  if (error) throw error;
  const plan = data as PromptPlan | null;
  if (!plan) throw new Error("That plan isn't there any more.");
  if (!needsPlacePrompt(plan, userId)) throw new Error("This plan doesn't need a place added.");
  return plan;
}

const newPlaceSchema = z.object({
  name: z.string().trim().min(1, "Give the place a name.").max(60),
  categories: categoriesSchema, // the first is the main category
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/**
 * Adds the confirmed match to the map and links the plan to it. A place already within 75 m is linked instead
 * of copied. A new place gets the plain defaults: not indoor, groups of 2 or more, open all the time.
 */
export async function addPlanPlace(planId: string, input: z.input<typeof newPlaceSchema>) {
  return memberAction(async ({ supabase, userId }) => {
    const plan = await loadPromptPlan(supabase, planId, userId);
    const match = newPlaceSchema.parse(input);

    const { data: existing, error: existingError } = await supabase.from("places").select("id, name, lat, lng");
    if (existingError) throw existingError;
    const near = placeNear((existing ?? []) as { id: string; name: string; lat: number; lng: number }[], match);

    let placeId: string;
    let name: string;
    let created = false;
    if (near) {
      placeId = near.id;
      name = near.name;
    } else {
      const { data, error } = await supabase
        .from("places")
        .insert({
          name: match.name,
          description: null,
          category: match.categories[0],
          categories: match.categories,
          indoor: false,
          min_group: 2,
          max_group: null,
          hours: null,
          lat: match.lat,
          lng: match.lng,
          created_by: userId,
        })
        .select("*")
        .single();
      if (error) throw error;
      placeId = (data as Place).id;
      name = (data as Place).name;
      created = true;
    }

    const { error: planError } = await supabase
      .from("plans")
      .update({ place_id: placeId, place_prompt_done_at: new Date().toISOString() })
      .eq("id", plan.id);
    if (planError) {
      if (created) await supabase.from("places").delete().eq("id", placeId);
      throw planError;
    }
    revalidatePath("/", "layout");
    return { placeId, created, name };
  });
}

/** Links the plan to a place that already exists (for example one just added by dropping a pin). */
export async function linkPlanPlace(planId: string, placeId: string) {
  return memberAction(async ({ supabase, userId }) => {
    const plan = await loadPromptPlan(supabase, planId, userId);
    const { error } = await supabase
      .from("plans")
      .update({ place_id: z.uuid().parse(placeId), place_prompt_done_at: new Date().toISOString() })
      .eq("id", plan.id);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

/** "Don't add it": the card never comes back for this plan. */
export async function dismissPlanPlace(planId: string) {
  return memberAction(async ({ supabase, userId }) => {
    const plan = await loadPromptPlan(supabase, planId, userId);
    const { error } = await supabase.from("plans").update({ place_prompt_done_at: new Date().toISOString() }).eq("id", plan.id);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

/**
 * Undo: puts the plan back (no place, prompt available again). The place is deleted only if this flow made
 * it (`created`), the caller made it, it is under 10 minutes old, and no other plan or post uses it.
 */
export async function undoPlanPlace(planId: string, placeId: string, created = false) {
  return memberAction(async ({ supabase, userId }) => {
    const pid = z.uuid().parse(planId);
    const placeUuid = z.uuid().parse(placeId);
    const { data: plan, error: planError } = await supabase.from("plans").select("id, created_by, place_id").eq("id", pid).maybeSingle();
    if (planError) throw planError;
    const row = plan as { id: string; created_by: string; place_id: string | null } | null;
    if (!row || row.created_by !== userId || row.place_id !== placeUuid) throw new Error("There's nothing to undo.");

    const { error } = await supabase.from("plans").update({ place_id: null, place_prompt_done_at: null }).eq("id", pid);
    if (error) throw error;

    let deleted = false;
    if (created) {
      const [place, others, posts] = await Promise.all([
        supabase.from("places").select("id, created_by, created_at").eq("id", placeUuid).maybeSingle(),
        supabase.from("plans").select("id", { count: "exact", head: true }).eq("place_id", placeUuid).neq("id", pid),
        supabase.from("posts").select("id", { count: "exact", head: true }).eq("place_id", placeUuid),
      ]);
      const p = place.data as { id: string; created_by: string | null; created_at: string } | null;
      if (p && !others.error && !posts.error) {
        const ok = mayDeleteOnUndo({
          created,
          placeCreatedBy: p.created_by,
          callerId: userId,
          placeCreatedAt: p.created_at,
          now: new Date(),
          otherPlans: others.count ?? 0,
          posts: posts.count ?? 0,
        });
        if (ok) {
          const { error: delError } = await supabase.from("places").delete().eq("id", placeUuid);
          deleted = !delError;
        }
      }
    }
    revalidatePath("/", "layout");
    return { deleted };
  });
}
