import type { Profile } from "@/lib/types";

/** Every admin is automatically a trip planner; a trip planner is not an admin. */
export const canPlanTrips = (p: Pick<Profile, "is_admin" | "is_trip_planner">) =>
  p.is_admin || p.is_trip_planner;
