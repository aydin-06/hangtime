"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserError, memberAction, type MemberContext } from "@/lib/auth";
import { CURRENCIES } from "@/lib/trips/costs";

// Every write goes through the database functions from migration 0012, which re-check who may do what
// (and keep the shares adding up to the amount exactly). Unlike the rest of the trip page, costs stay open
// after the trip is over: the functions only refuse expense changes on an archived trip.

const refresh = (slug: string) => {
  revalidatePath(`/trips/${slug}`);
};

async function slugOf(ctx: MemberContext, tripId: string): Promise<string> {
  const id = z.uuid().parse(tripId);
  const { data } = await ctx.supabase.from("trips").select("slug").eq("id", id).maybeSingle();
  if (!data) throw new UserError("That trip doesn't exist.");
  return (data as { slug: string }).slug;
}

const expenseSchema = z.object({
  expenseId: z.uuid().nullable(),
  description: z.string().trim().min(1, "Say what it was for.").max(80, "Up to 80 characters."),
  amountCents: z.number().int().min(1, "Enter an amount.").max(10_000_000, "That's over $100,000.00."),
  paidBy: z.uuid(),
  spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  split: z.array(z.uuid()).min(1, "Pick at least one person.").max(200),
});
export type ExpenseInput = z.input<typeof expenseSchema>;

/** Adds an expense (expenseId null) or edits one, replacing its shares. Returns the expense id. */
export async function saveExpense(tripId: string, input: ExpenseInput) {
  return memberAction(async (ctx) => {
    const slug = await slugOf(ctx, tripId);
    const v = expenseSchema.parse(input);
    if (new Set(v.split).size !== v.split.length) throw new UserError("Someone is in the split twice.");
    const { data, error } = await ctx.supabase.rpc("save_trip_expense", {
      p_trip: tripId,
      p_expense: v.expenseId,
      p_description: v.description,
      p_amount_cents: v.amountCents,
      p_paid_by: v.paidBy,
      p_spent_on: v.spentOn,
      p_split: v.split,
    });
    if (error) throw error;
    refresh(slug);
    return { id: data as string };
  });
}

export async function deleteExpense(tripId: string, expenseId: string) {
  return memberAction(async (ctx) => {
    const slug = await slugOf(ctx, tripId);
    const { error } = await ctx.supabase.rpc("delete_trip_expense", { p_expense: z.uuid().parse(expenseId) });
    if (error) throw error;
    refresh(slug);
  });
}

/** "Jo paid Max back $42." Returns the payment's id so the toast can undo it. */
export async function markPaid(tripId: string, from: string, to: string, cents: number) {
  return memberAction(async (ctx) => {
    const slug = await slugOf(ctx, tripId);
    const v = z
      .object({ from: z.uuid(), to: z.uuid(), cents: z.number().int().min(1, "Enter an amount.").max(10_000_000, "That's over $100,000.00.") })
      .parse({ from, to, cents });
    const { data, error } = await ctx.supabase.rpc("record_settlement", { p_trip: tripId, p_from: v.from, p_to: v.to, p_amount_cents: v.cents });
    if (error) throw error;
    refresh(slug);
    return { id: data as string };
  });
}

export async function undoPayment(tripId: string, paymentId: string) {
  return memberAction(async (ctx) => {
    const slug = await slugOf(ctx, tripId);
    const { error } = await ctx.supabase.rpc("delete_settlement", { p_id: z.uuid().parse(paymentId) });
    if (error) throw error;
    refresh(slug);
  });
}

/** Planners only, and only while the trip has no expenses. */
export async function setCurrency(tripId: string, currency: string) {
  return memberAction(async (ctx) => {
    const slug = await slugOf(ctx, tripId);
    const code = z.enum(CURRENCIES).parse(currency);
    const { error } = await ctx.supabase.rpc("set_trip_currency", { p_trip: tripId, p_currency: code });
    if (error) throw error;
    refresh(slug);
  });
}
