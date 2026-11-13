"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { safeNext } from "@/lib/redirect";
import { friendlyError } from "@/lib/auth";
import type { ActionResult } from "@/lib/types";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

/** Sends a Supabase magic link. No passwords. */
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

const joinSchema = z.object({
  code: z.string().trim().min(1, "Enter the invite code."),
  displayName: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(30, "Names can be up to 30 characters."),
});

/** Redeems the shared invite code and creates the caller's profile. */
export async function redeemInvite(
  code: string,
  displayName: string,
  next?: string,
): Promise<ActionResult> {
  const parsed = joinSchema.safeParse({ code, displayName });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form." };
  }
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { ok: false, error: "Please sign in again." };

  const { error } = await supabase.rpc("redeem_invite", {
    code: parsed.data.code,
    display_name: parsed.data.displayName,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  redirect(safeNext(next));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
