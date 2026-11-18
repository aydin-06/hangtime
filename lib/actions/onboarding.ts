"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { AFTER_WELCOME_COOKIE } from "@/lib/onboarding";
import { safeNext } from "@/lib/redirect";

/**
 * Ends the welcome steps: marks the caller as onboarded, then goes where they were headed when they joined (the
 * saved path), else to their first plan or Home. Each button on the last screen is a form that calls this.
 */
export async function finishOnboarding(target: "plan" | "home") {
  const { supabase, userId } = await getSession();
  if (!userId) redirect("/login");
  const { error } = await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", userId);
  if (error) throw error;

  const jar = await cookies();
  const saved = jar.get(AFTER_WELCOME_COOKIE)?.value;
  jar.delete(AFTER_WELCOME_COOKIE);
  revalidatePath("/", "layout");
  const next = safeNext(saved, "");
  redirect(next || (target === "plan" ? "/plans/new" : "/"));
}
