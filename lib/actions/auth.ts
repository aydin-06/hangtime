"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { AFTER_WELCOME_COOKIE, startingName } from "@/lib/onboarding";
import { safeNext } from "@/lib/redirect";
import { friendlyError } from "@/lib/auth";
import type { ActionResult } from "@/lib/types";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

/** Emails a one-time sign-in code (and, if the template still has it, a link). No passwords. */
export async function sendMagicLink(
  email: string,
  next?: string,
): Promise<ActionResult> {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid email." };
  }
  const target = safeNext(next);
  // Remember where to go after sign-in without relying on redirect-URL query matching.
  const cookieStore = await cookies();
  cookieStore.set("ht_next", target, {
    httpOnly: true,
    sameSite: "lax",
    secure: publicEnv.siteUrl.startsWith("https://"),
    maxAge: 60 * 30,
    path: "/",
  });

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: {
      emailRedirectTo: `${publicEnv.siteUrl}/auth/callback`,
      shouldCreateUser: true,
    },
  });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, data: undefined };
}

const codeSchema = z
  .string()
  .trim()
  .regex(/^\d{6,10}$/, "Enter the code from your email.");

/**
 * Verifies the one-time code from the sign-in email. Unlike a link, a typed code
 * can't be used up by a mail scanner (Stanford's, for one) before the person gets to it.
 * Redirects to the app (members) or /join (non-members) on success.
 */
export async function verifyEmailCode(
  email: string,
  code: string,
  next?: string,
): Promise<ActionResult> {
  const parsedEmail = emailSchema.safeParse(email);
  const parsedCode = codeSchema.safeParse(code);
  if (!parsedEmail.success) {
    return { ok: false, error: parsedEmail.error.issues[0]?.message ?? "Invalid email." };
  }
  if (!parsedCode.success) {
    return { ok: false, error: parsedCode.error.issues[0]?.message ?? "Invalid code." };
  }
  const target = safeNext(next);

  const supabase = await createClient();
  // type "email" covers both existing users (magic link) and first-time sign-ups.
  const { data, error } = await supabase.auth.verifyOtp({
    email: parsedEmail.data,
    token: parsedCode.data,
    type: "email",
  });
  if (error || !data.user) {
    return { ok: false, error: "That code isn't right or has expired. Request a new one." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", data.user.id)
    .maybeSingle();

  const cookieStore = await cookies();
  cookieStore.delete("ht_next");
  if (profile) redirect(target);
  redirect(target === "/" ? "/join" : `/join?next=${encodeURIComponent(target)}`);
}

const joinSchema = z.object({ code: z.string().trim().min(1, "Enter the invite code.") });

/**
 * Redeems the shared invite code and creates the caller's profile, then sends them to the welcome steps.
 * The join page only asks for the code; the profile starts with a stand-in name (their first name from the
 * sign-in provider, else the start of their email, else "Friend") that they change on the first welcome step.
 * Where they were headed is kept in a cookie and used when they finish.
 */
export async function redeemInvite(code: string, next?: string): Promise<ActionResult> {
  const parsed = joinSchema.safeParse({ code });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form." };
  }
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { ok: false, error: "Please sign in again." };

  const { error } = await supabase.rpc("redeem_invite", {
    code: parsed.data.code,
    display_name: startingName(claims.claims as { email?: unknown; user_metadata?: Record<string, unknown> }),
  });
  if (error) return { ok: false, error: friendlyError(error) };

  const target = safeNext(next);
  if (target !== "/") {
    const cookieStore = await cookies();
    cookieStore.set(AFTER_WELCOME_COOKIE, target, {
      httpOnly: true,
      sameSite: "lax",
      secure: publicEnv.siteUrl.startsWith("https://"),
      maxAge: 60 * 60 * 24,
      path: "/",
    });
  }
  redirect("/welcome/name");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
