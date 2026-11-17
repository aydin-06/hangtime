"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserError, memberAction } from "@/lib/auth";
import { canPlanTrips } from "@/lib/roles";
import { coverThumbPath, isCoverPathOf } from "@/lib/trip-summary";

/**
 * Sets (or, with null, clears) a trip's cover. The browser has already uploaded the photo and its
 * thumbnail to trips/{trip}/; this checks the path, calls the database function that only trip planners
 * can run, then deletes the previous files. The database enforces the planner rule regardless.
 */
export async function setTripCover(tripId: string, path: string | null) {
  return memberAction(async ({ supabase, profile }) => {
    if (!canPlanTrips(profile)) throw new UserError("Only trip planners can change a cover photo.");
    const id = z.uuid().parse(tripId);
    if (path !== null && !isCoverPathOf(path, id)) throw new UserError("That isn't this trip's cover photo.");

    if (path) {
      const file = path.split("/").pop() as string;
      const { data: found } = await supabase.storage.from("media").list(`trips/${id}`, { search: file.replace(/\.jpg$/, "") });
      if (!found?.some((f) => f.name === file)) throw new UserError("That photo didn't finish uploading. Try again.");
    }

    const { data: prev } = await supabase.from("trips").select("cover_path").eq("id", id).maybeSingle();
    const { error } = await supabase.rpc("set_trip_cover", { p_trip: id, p_path: path });
    if (error) throw error;

    const old = (prev as { cover_path: string | null } | null)?.cover_path;
    if (old && old !== path) await supabase.storage.from("media").remove([old, coverThumbPath(old)]);
    revalidatePath("/trips", "layout");
  });
}
