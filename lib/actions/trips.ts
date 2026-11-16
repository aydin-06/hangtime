"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserError, memberAction, type MemberContext } from "@/lib/auth";
import { canPlanTrips } from "@/lib/roles";
import { tripStatus } from "@/lib/trips";

const refresh = (slug: string) => {
  revalidatePath(`/trips/${slug}`);
  revalidatePath("/", "layout");
};

/**
 * Loads a trip and refuses changes to a past trip unless the caller is a trip planner
 * ("past trips are read-only for members"). Returns the trip.
 */
async function openTrip(ctx: MemberContext, tripId: string) {
  const id = z.uuid().parse(tripId);
  const { data: trip } = await ctx.supabase
    .from("trips")
    .select("id, slug, start_date, end_date, timezone, archived_at")
    .eq("id", id)
    .maybeSingle();
  if (!trip) throw new UserError("That trip doesn't exist.");
  if (tripStatus(trip) === "past" && !canPlanTrips(ctx.profile)) {
    throw new UserError("This trip has happened, so it's read-only.");
  }
  return trip as { id: string; slug: string; start_date: string; end_date: string; timezone: string; archived_at: string | null };
}

/** "I'm going" and "Can't make it". Instant, no approval. Going means no opt-out row. */
export async function setGoing(tripId: string, going: boolean) {
  return memberAction(async (ctx) => {
    const trip = await openTrip(ctx, tripId);
    if (going) {
      const { error } = await ctx.supabase.from("trip_optouts").delete().eq("trip_id", trip.id).eq("user_id", ctx.userId);
      if (error) throw error;
    } else {
      const { error } = await ctx.supabase.from("trip_optouts").upsert({ trip_id: trip.id, user_id: ctx.userId }, { onConflict: "trip_id,user_id", ignoreDuplicates: true });
      if (error) throw error;
    }
    refresh(trip.slug);
  });
}

// ---- Travel: each member edits only their own row ----------------------------------------------

const localTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, "Enter a date and time.")
  .nullish()
  .transform((v) => (v ? (v.length === 16 ? `${v}:00` : v) : null));
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Up to ${max} characters.`)
    .nullish()
    .transform((v) => (v ? v : null));

const legSchema = z
  .object({
    mode: z.enum(["flight", "car", "other"]),
    carrier: text(40),
    number: text(12),
    from_place: text(60),
    to_place: text(60),
    departs_at: localTime,
    arrives_at: localTime,
    note: text(200),
  })
  .nullable(); // null = no leg entered (removes the row)

export type TravelInput = {
  arriving: z.input<typeof legSchema>;
  leaving: z.input<typeof legSchema>;
};

/** Saves the caller's arriving and leaving details. A null leg removes that direction. */
export async function saveTravel(tripId: string, input: TravelInput) {
  return memberAction(async (ctx) => {
    const trip = await openTrip(ctx, tripId);
    const legs = z.object({ arriving: legSchema, leaving: legSchema }).parse(input);
    for (const direction of ["arriving", "leaving"] as const) {
      const leg = legs[direction];
      if (!leg) {
        const { error } = await ctx.supabase.from("trip_travel").delete().eq("trip_id", trip.id).eq("user_id", ctx.userId).eq("direction", direction);
        if (error) throw error;
        continue;
      }
      const row = { ...leg, trip_id: trip.id, user_id: ctx.userId, direction, updated_at: new Date().toISOString() };
      const { data: existing } = await ctx.supabase
        .from("trip_travel")
        .select("id")
        .eq("trip_id", trip.id)
        .eq("user_id", ctx.userId)
        .eq("direction", direction)
        .maybeSingle();
      const { error } = existing
        ? await ctx.supabase.from("trip_travel").update(row).eq("id", existing.id)
        : await ctx.supabase.from("trip_travel").insert(row);
      if (error) throw error;
    }
    refresh(trip.slug);
  });
}

// ---- Ideas and votes: anyone, instantly ---------------------------------------------------------

const httpUrl = z
  .string()
  .trim()
  .max(500)
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\/\S+$/i.test(v), "Links must start with http:// or https://");

const ideaSchema = z.object({
  title: z.string().trim().min(1, "Give the idea a title.").max(80, "Titles can be up to 80 characters."),
  note: text(500),
  url: httpUrl,
});

export async function addIdea(tripId: string, input: z.input<typeof ideaSchema>) {
  return memberAction(async (ctx) => {
    const trip = await openTrip(ctx, tripId);
    const idea = ideaSchema.parse(input);
    const { error } = await ctx.supabase.from("trip_ideas").insert({ ...idea, trip_id: trip.id, created_by: ctx.userId });
    if (error) throw error;
    refresh(trip.slug);
  });
}

export async function deleteIdea(ideaId: string) {
  return memberAction(async (ctx) => {
    const id = z.uuid().parse(ideaId);
    const { data: idea } = await ctx.supabase.from("trip_ideas").select("trip_id").eq("id", id).maybeSingle();
    if (!idea) return;
    const trip = await openTrip(ctx, idea.trip_id as string);
    const { error } = await ctx.supabase.from("trip_ideas").delete().eq("id", id);
    if (error) throw error;
    refresh(trip.slug);
  });
}

/** One vote per member per idea, toggled. */
export async function toggleVote(ideaId: string, vote: boolean) {
  return memberAction(async (ctx) => {
    const id = z.uuid().parse(ideaId);
    const { data: idea } = await ctx.supabase.from("trip_ideas").select("trip_id").eq("id", id).maybeSingle();
    if (!idea) throw new UserError("That idea no longer exists.");
    const trip = await openTrip(ctx, idea.trip_id as string);
    const { error } = vote
      ? await ctx.supabase.from("trip_idea_votes").upsert({ idea_id: id, user_id: ctx.userId }, { onConflict: "idea_id,user_id", ignoreDuplicates: true })
      : await ctx.supabase.from("trip_idea_votes").delete().eq("idea_id", id).eq("user_id", ctx.userId);
    if (error) throw error;
    refresh(trip.slug);
  });
}

/** Trip planners: pin an idea to a day (and optional time) as a linked itinerary item. */
export async function pinIdea(ideaId: string, day: string, time: string | null) {
  return memberAction(async (ctx) => {
    if (!canPlanTrips(ctx.profile)) throw new UserError("Only trip planners can do that.");
    const id = z.uuid().parse(ideaId);
    const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a day.").parse(day);
    const t = z.string().regex(/^\d{2}:\d{2}$/, "Enter a time like 19:00.").nullable().parse(time);
    const { data: idea } = await ctx.supabase.from("trip_ideas").select("trip_id").eq("id", id).maybeSingle();
    if (!idea) throw new UserError("That idea no longer exists.");
    const trip = await openTrip(ctx, idea.trip_id as string);
    const { error } = await ctx.supabase.rpc("pin_idea", { p_idea: id, p_starts_at: `${d}T${t ?? "00:00"}:00`, p_ends_at: null });
    if (error) throw error;
    refresh(trip.slug);
  });
}
