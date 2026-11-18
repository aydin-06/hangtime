import "server-only";
import { cache } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, Profile } from "@/lib/types";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = (data?.claims?.sub as string | undefined) ?? null;
  return { supabase, userId };
});

export const getProfile = cache(async (): Promise<Profile | null> => {
  const { supabase, userId } = await getSession();
  if (!userId) return null;
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  return (data as Profile | null) ?? null;
});

/**
 * For the welcome steps: signed in and a member, but no onboarding check (so the steps never loop back to
 * themselves). Everything else uses requireMember.
 */
export async function requireJoined(next?: string) {
  const { supabase, userId } = await getSession();
  const q = next && next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
  if (!userId) redirect(`/login${q}`);
  const profile = await getProfile();
  if (!profile) redirect(`/join${q}`);
  return { supabase, userId, profile };
}

/**
 * For pages and layouts: redirects when signed out, not yet a member, or a new member who hasn't finished the
 * welcome steps. (Only a profile that really has `onboarded_at` null counts as new: members from before the
 * welcome steps were marked onboarded by the migration, and a column that isn't there yet is not "new".)
 */
export async function requireMember(next?: string) {
  const ctx = await requireJoined(next);
  if (ctx.profile.onboarded_at === null) redirect("/welcome");
  return ctx;
}

export type MemberContext = Awaited<ReturnType<typeof requireMember>>;

/**
 * Wraps a server action: checks membership, runs it, and returns a typed
 * result instead of throwing. Failures become `{ ok: false, error }`.
 */
export async function memberAction<T = undefined>(
  fn: (ctx: MemberContext) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const { supabase, userId } = await getSession();
    if (!userId) return { ok: false, error: "Please sign in again." };
    const profile = await getProfile();
    if (!profile) return { ok: false, error: "Join the group first." };
    const data = await fn({ supabase, userId, profile });
    return { ok: true, data };
  } catch (err) {
    unstable_rethrow(err);
    return { ok: false, error: friendlyError(err) };
  }
}

/** Turn database and validation errors into short human messages. */
export function friendlyError(err: unknown): string {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err && "message" in err
        ? String((err as { message: unknown }).message)
        : "Something went wrong";
  if (/row-level security|permission denied/i.test(message)) {
    return "You can't do that, or this plan has already started.";
  }
  if (/invalid invite code/i.test(message)) return "That invite code isn't right.";
  if (/already a member/i.test(message)) return "You're already in the group.";
  if (/admin only/i.test(message)) return "Only admins can do that.";
  return message.replace(/^error:\s*/i, "");
}

export class UserError extends Error {}
