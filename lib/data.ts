import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/auth";
import type {
  AvailabilityData,
  BusyBlock,
  Conflict,
  ConfirmedPlan,
} from "@/lib/availability";
import type {
  BusyBlockRow,
  CalendarImport,
  ConflictRow,
  GroupPublic,
  Home,
  Place,
  PlanWithRsvps,
  Plan,
  Profile,
  Rsvp,
} from "@/lib/types";

// All reads use the signed-in member's own Supabase session. Row-level
// security does the gatekeeping; the service-role key is never used.

export const getGroup = cache(async (): Promise<GroupPublic> => {
  const { supabase } = await getSession();
  const { data } = await supabase.from("group_public").select("*").maybeSingle();
  return (
    (data as GroupPublic | null) ?? {
      name: "Hangtime",
      center_lat: 37.4275,
      center_lng: -122.1697,
      default_zoom: 15,
    }
  );
});

export const getMembers = cache(async (): Promise<Profile[]> => {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Profile[];
});

export const getHomes = cache(async (): Promise<Home[]> => {
  const { supabase } = await getSession();
  const { data, error } = await supabase.from("homes").select("*");
  if (error) throw error;
  return (data ?? []) as Home[];
});

export const getPlaces = cache(async (): Promise<Place[]> => {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("places")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Place[];
});

function attachRsvps(plans: Plan[], rsvps: Rsvp[]): PlanWithRsvps[] {
  const byPlan = new Map<string, Rsvp[]>();
  for (const r of rsvps) {
    const list = byPlan.get(r.plan_id);
    if (list) list.push(r);
    else byPlan.set(r.plan_id, [r]);
  }
  return plans.map((p) => ({ ...p, rsvps: byPlan.get(p.id) ?? [] }));
}

/** Every plan with its RSVPs. A friend group of ~10 stays small, so one query is fine. */
export const getPlans = cache(async (): Promise<PlanWithRsvps[]> => {
  const { supabase } = await getSession();
  const [plans, rsvps] = await Promise.all([
    supabase.from("plans").select("*").order("starts_at", { ascending: true }),
    supabase.from("plan_rsvps").select("plan_id, user_id, response"),
  ]);
  if (plans.error) throw plans.error;
  if (rsvps.error) throw rsvps.error;
  return attachRsvps((plans.data ?? []) as Plan[], (rsvps.data ?? []) as Rsvp[]);
});

export async function getPlace(id: string): Promise<Place | null> {
  const { supabase } = await getSession();
  const { data } = await supabase.from("places").select("*").eq("id", id).maybeSingle();
  return (data as Place | null) ?? null;
}

export async function getPlan(id: string): Promise<PlanWithRsvps | null> {
  const { supabase } = await getSession();
  const [plan, rsvps] = await Promise.all([
    supabase.from("plans").select("*").eq("id", id).maybeSingle(),
    supabase.from("plan_rsvps").select("plan_id, user_id, response").eq("plan_id", id),
  ]);
  if (plan.error || !plan.data) return null;
  return {
    ...(plan.data as Plan),
    rsvps: (rsvps.data ?? []) as Rsvp[],
  };
}

/** Everything `findFreeWindows` and the heatmap need for a time range. */
export async function getAvailabilityData(
  from: Date,
  to: Date,
): Promise<AvailabilityData> {
  const { supabase } = await getSession();
  const [members, blocks, conflicts, plans] = await Promise.all([
    getMembers(),
    // Views: labels are already nulled unless the viewer may see them.
    supabase.from("group_busy_blocks").select("*"),
    supabase
      .from("group_conflicts")
      .select("*")
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString()),
    supabase
      .from("plans")
      .select("id, title, starts_at, ends_at")
      .eq("status", "confirmed")
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString()),
  ]);
  if (blocks.error) throw blocks.error;
  if (conflicts.error) throw conflicts.error;
  if (plans.error) throw plans.error;

  const planRows = (plans.data ?? []) as Pick<
    Plan,
    "id" | "title" | "starts_at" | "ends_at"
  >[];
  let rsvps: Pick<Rsvp, "plan_id" | "user_id">[] = [];
  if (planRows.length > 0) {
    const r = await supabase
      .from("plan_rsvps")
      .select("plan_id, user_id")
      .eq("response", "in")
      .in(
        "plan_id",
        planRows.map((p) => p.id),
      );
    if (r.error) throw r.error;
    rsvps = (r.data ?? []) as typeof rsvps;
  }

  return {
    members: members.map((m) => ({ id: m.id, name: m.display_name })),
    busyBlocks: ((blocks.data ?? []) as BusyBlockRow[]).map(
      (b): BusyBlock => ({
        userId: b.user_id,
        dayOfWeek: b.day_of_week,
        startMin: b.start_min,
        endMin: b.end_min,
        label: b.label,
      }),
    ),
    conflicts: ((conflicts.data ?? []) as ConflictRow[]).map(
      (c): Conflict => ({
        userId: c.user_id,
        startsAt: new Date(c.starts_at),
        endsAt: new Date(c.ends_at),
        label: c.label,
      }),
    ),
    confirmedPlans: planRows.map(
      (p): ConfirmedPlan => ({
        id: p.id,
        title: p.title,
        startsAt: new Date(p.starts_at),
        endsAt: new Date(p.ends_at),
        inUserIds: rsvps.filter((r) => r.plan_id === p.id).map((r) => r.user_id),
      }),
    ),
  };
}

/** The caller's own weekly blocks and upcoming one-off conflicts. */
export async function getMySchedule(userId: string) {
  const { supabase } = await getSession();
  const [blocks, conflicts] = await Promise.all([
    supabase
      .from("busy_blocks")
      .select("*")
      .eq("user_id", userId)
      .order("day_of_week")
      .order("start_min"),
    supabase
      .from("conflicts")
      .select("*")
      .eq("user_id", userId)
      .eq("source", "manual") // imported events are summarised by their calendar instead
      .gt("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true }),
  ]);
  if (blocks.error) throw blocks.error;
  if (conflicts.error) throw conflicts.error;
  return {
    blocks: (blocks.data ?? []) as BusyBlockRow[],
    conflicts: (conflicts.data ?? []) as ConflictRow[],
  };
}

/** Admin only (RLS): the invite code. Returns null for non-admins. */
export async function getInviteCode(): Promise<string | null> {
  const { supabase } = await getSession();
  const { data } = await supabase
    .from("group_settings")
    .select("invite_code")
    .maybeSingle();
  return (data as { invite_code: string } | null)?.invite_code ?? null;
}

/** The caller's connected calendars. Never selects the encrypted link. */
export async function getCalendarImports(): Promise<CalendarImport[]> {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("calendar_imports")
    .select(
      "id, kind, name, include_titles, last_attempt_at, last_synced_at, last_status, last_error, failure_count, event_count, created_at",
    )
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CalendarImport[];
}
