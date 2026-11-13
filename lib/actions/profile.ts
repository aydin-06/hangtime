"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberAction } from "@/lib/auth";

const nameSchema = z.string().trim().min(1, "Enter your name.").max(30);

export async function updateDisplayName(name: string) {
  return memberAction(async ({ supabase, userId }) => {
    const parsed = nameSchema.parse(name);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: parsed })
      .eq("id", userId);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

/** Whether other members see what you're busy with. Off by default. */
export async function setShareDetails(share: boolean) {
  return memberAction(async ({ supabase, userId }) => {
    const { error } = await supabase
      .from("profiles")
      .update({ share_details: z.boolean().parse(share) })
      .eq("id", userId);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

const homeSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Add the building name, for example Roble.")
    .max(40, "Keep the label under 40 characters."),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export async function setHome(input: z.infer<typeof homeSchema>) {
  return memberAction(async ({ supabase, userId }) => {
    const home = homeSchema.parse(input);
    const { error } = await supabase.from("homes").upsert({
      user_id: userId,
      ...home,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

export async function clearHome() {
  return memberAction(async ({ supabase, userId }) => {
    const { error } = await supabase.from("homes").delete().eq("user_id", userId);
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}
