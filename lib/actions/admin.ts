"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberAction } from "@/lib/auth";

export async function rotateInviteCode() {
  return memberAction(async ({ supabase }) => {
    const { data, error } = await supabase.rpc("rotate_invite_code");
    if (error) throw error;
    revalidatePath("/settings");
    return data as string;
  });
}

export async function removeMember(target: string) {
  return memberAction(async ({ supabase }) => {
    const { error } = await supabase.rpc("remove_member", {
      target: z.uuid().parse(target),
    });
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}

/** Admin only: make a member a trip planner (or take it away). Admins are always planners. */
export async function setTripPlanner(target: string, value: boolean) {
  return memberAction(async ({ supabase }) => {
    const { error } = await supabase.rpc("set_trip_planner", {
      target: z.uuid().parse(target),
      value: z.boolean().parse(value),
    });
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}
