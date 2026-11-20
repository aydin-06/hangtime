import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/auth";
import { signPaths } from "@/lib/signed-media";
import type {
  AvailabilityData,
  BusyBlock,
  Conflict,
  ConfirmedPlan,
  Skip,
} from "@/lib/availability";
import { HANG_WINDOW_DAYS, rankPlaces, type PlaceRank } from "@/lib/places-rank";
import { clipToDay, earlyTail, ownedManual, type ImportedInterval, type ManualInterval, type WeekDayData } from "@/lib/manual-week";
import { addDaysKey, ptDateKey, ptToDate } from "@/lib/time";
import { countdownLabel, tripRange, tripStatus, type TripLike } from "@/lib/trips";
import { describeChange, type ChangeView } from "@/lib/trip-diff";
import type { TripCosts } from "@/lib/trips/costs";
import type {
  BusyBlockRow,
  CalendarImport,
  CalendarPlan,
  MemberWithAvatar,
  ConflictRow,
  GroupPublic,
  Home,
  Place,
  PlanWithRsvps,
  Post,
  PostFull,
  PostMedia,
  Suggestion,
  Plan,
  TripChangeRequest,
  TripIdea,
  TripItem,
  TripTravel,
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

/** Every member, each with a signed photo URL (one batch call, valid one hour) or null. */
export const getMembers = cache(async (): Promise<MemberWithAvatar[]> => {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  const members = (data ?? []) as Profile[];
  const signed = await signPaths(members.map((m) => m.avatar_path));
  return members.map((m) => ({ ...m, avatarUrl: m.avatar_path ? (signed[m.avatar_path] ?? null) : null }));
});

/**
 * Every proposed or confirmed plan that overlaps [from, to), for the group calendar. Cancelled plans
 * are never returned. `where` is the place name or the custom location text.
 */
export async function getCalendarPlans(from: Date, to: Date): Promise<CalendarPlan[]> {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("plans")
    .select("id, title, starts_at, ends_at, status, color, min_in, place_id, custom_location")
    .in("status", ["proposed", "confirmed"])
    .lt("starts_at", to.toISOString())
    .gt("ends_at", from.toISOString())
    .order("starts_at", { ascending: true });
  if (error) throw error;
  const plans = (data ?? []) as {
    id: string; title: string; starts_at: string; ends_at: string; status: "proposed" | "confirmed";
    color: string; min_in: number; place_id: string | null; custom_location: string | null;
  }[];
  if (plans.length === 0) return [];

  const placeIds = [...new Set(plans.map((p) => p.place_id).filter((x): x is string => !!x))];
  const [rsvps, places] = await Promise.all([
    supabase.from("plan_rsvps").select("plan_id, response").in("plan_id", plans.map((p) => p.id)).eq("response", "in"),
    placeIds.length ? supabase.from("places").select("id, name").in("id", placeIds) : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
  ]);
  if (rsvps.error) throw rsvps.error;
  if (places.error) throw places.error;
  const counts = new Map<string, number>();
  for (const r of (rsvps.data ?? []) as { plan_id: string }[]) counts.set(r.plan_id, (counts.get(r.plan_id) ?? 0) + 1);
  const names = new Map(((places.data ?? []) as { id: string; name: string }[]).map((p) => [p.id, p.name]));

  return plans.map((p) => ({
    id: p.id,
    title: p.title,
    startsAt: p.starts_at,
    endsAt: p.ends_at,
    status: p.status,
    color: p.color,
    minIn: p.min_in,
    inCount: counts.get(p.id) ?? 0,
    where: (p.place_id && names.get(p.place_id)) || p.custom_location || "Location TBD",
  }));
}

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

/**
 * The hang counts behind the map's stars: confirmed plans with a place (when they ended) and standalone posts
 * with a place (a post from a plan doesn't count twice), over the last 90 days. Keyed by place id; only places
 * with at least one hang are in it. Plain data, so it can go straight to the client map.
 */
export const getPlaceRanks = cache(async (): Promise<Record<string, PlaceRank>> => {
  const { supabase } = await getSession();
  const now = new Date();
  const since = new Date(now.getTime() - HANG_WINDOW_DAYS * 86_400_000);
  const [plans, posts, places] = await Promise.all([
    supabase
      .from("plans")
      .select("place_id, ends_at")
      .eq("status", "confirmed")
      .not("place_id", "is", null)
      .gte("ends_at", since.toISOString())
      .lte("ends_at", now.toISOString()),
    supabase
      .from("posts")
      .select("place_id, happened_on")
      .not("place_id", "is", null)
      .is("plan_id", null)
      .eq("hidden", false)
      .gte("happened_on", addDaysKey(ptDateKey(since), -1)),
    getPlaces(),
  ]);
  if (plans.error) throw plans.error;
  if (posts.error) throw posts.error;
  const hangs = [
    ...((plans.data ?? []) as { place_id: string; ends_at: string }[]).map((r) => ({ placeId: r.place_id, at: r.ends_at })),
    ...((posts.data ?? []) as { place_id: string; happened_on: string }[]).map((r) => ({ placeId: r.place_id, at: r.happened_on })),
  ];
  const names = Object.fromEntries(places.map((p) => [p.id, p.name]));
  return Object.fromEntries(rankPlaces(hangs, names, now));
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
  const [members, blocks, conflicts, plans, skips] = await Promise.all([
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
    supabase
      .from("busy_skips")
      .select("user_id, day, start_min, end_min")
      .gte("day", ptDateKey(from))
      .lte("day", ptDateKey(to)),
  ]);
  if (skips.error) throw skips.error;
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
    skips: (
      (skips.data ?? []) as { user_id: string; day: string; start_min: number; end_min: number }[]
    ).map((s): Skip => ({ userId: s.user_id, dateKey: s.day, startMin: s.start_min, endMin: s.end_min })),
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

export type WeekDay = WeekDayData;

/**
 * One Pacific week (Monday first) of the caller's dated schedule: hand-painted busy
 * times, weekly-skips, and read-only events from connected calendars.
 */
export async function getWeekEdits(
  userId: string,
  weekKey: string,
  calendarNames: Map<string, string>,
): Promise<WeekDay[]> {
  const { supabase } = await getSession();
  const from = ptToDate(weekKey, 0);
  const to = ptToDate(addDaysKey(weekKey, 7), 0);
  const [conflicts, skips] = await Promise.all([
    supabase
      .from("conflicts")
      .select("starts_at, ends_at, label, source, import_id")
      .eq("user_id", userId)
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString()),
    supabase
      .from("busy_skips")
      .select("day, start_min, end_min")
      .eq("user_id", userId)
      .gte("day", weekKey)
      .lte("day", addDaysKey(weekKey, 6)),
  ]);
  if (conflicts.error) throw conflicts.error;
  if (skips.error) throw skips.error;

  const rows = (conflicts.data ?? []) as {
    starts_at: string;
    ends_at: string;
    label: string | null;
    source: "manual" | "import";
    import_id: string | null;
  }[];
  const skipRows = (skips.data ?? []) as { day: string; start_min: number; end_min: number }[];

  return Array.from({ length: 7 }, (_, i) => {
    const dateKey = addDaysKey(weekKey, i);
    const manual: ManualInterval[] = [];
    const imported: ImportedInterval[] = [];
    let tailEnd: number | null = null;
    for (const r of rows) {
      const startsAt = new Date(r.starts_at);
      const endsAt = new Date(r.ends_at);
      const tail = earlyTail(startsAt, endsAt, dateKey);
      if (tail != null) tailEnd = Math.max(tailEnd ?? 0, tail);
      if (r.source === "import") {
        const clip = clipToDay(startsAt, endsAt, dateKey);
        if (clip) imported.push({ ...clip, label: r.label, calendar: calendarNames.get(r.import_id ?? "") ?? "Calendar" });
      } else {
        // Hand-painted events belong to the day they start on and may run past midnight.
        const owned = ownedManual(startsAt, endsAt, dateKey);
        if (owned) manual.push({ ...owned, label: r.label });
      }
    }
    return {
      dateKey,
      manual,
      imported,
      tailEnd,
      skips: skipRows.filter((s) => s.day === dateKey).map((s) => ({ start: s.start_min, end: s.end_min })),
    };
  });
}

export type TripRow = TripLike & {
  id: string;
  slug: string;
  name: string;
  destination: string | null;
  summary: string | null;
  cover_path: string | null;
  currency: string; // the one currency this trip's costs use, a three-letter code
};

export type TripMenuItem = { slug: string; name: string; range: string; countdown: string };
export type TripsMenuData = { upcoming: TripMenuItem[]; past: TripMenuItem[]; pending: number };

export const getTrips = cache(async (): Promise<TripRow[]> => {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("trips")
    .select("id, slug, name, destination, summary, cover_path, currency, start_date, end_date, timezone, archived_at")
    .order("start_date", { ascending: true });
  if (error) throw error;
  return (data ?? []) as TripRow[];
});

/** Everything the Trips menu shows. Pending-review count is only fetched for trip planners. */
export async function getTripsMenu(isPlanner: boolean): Promise<TripsMenuData> {
  const { supabase } = await getSession();
  const now = new Date();
  const trips = await getTrips();
  const item = (t: TripRow): TripMenuItem => ({
    slug: t.slug,
    name: t.name,
    range: tripRange(t),
    countdown: countdownLabel(t, now),
  });
  const upcoming = trips.filter((t) => tripStatus(t, now) !== "past").map(item);
  const past = trips
    .filter((t) => tripStatus(t, now) === "past")
    .sort((a, b) => b.end_date.localeCompare(a.end_date))
    .map(item);

  let pending = 0;
  if (isPlanner) {
    const { count } = await supabase
      .from("trip_change_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    pending = count ?? 0;
  }
  return { upcoming, past, pending };
}

/** A post with its media (in order) and the people who were there. Null if missing or hidden from the caller. */
export async function getPost(id: string): Promise<PostFull | null> {
  const { supabase } = await getSession();
  const { data: post } = await supabase.from("posts").select("*").eq("id", id).maybeSingle();
  if (!post) return null;
  const [media, people] = await Promise.all([
    supabase.from("post_media").select("*").eq("post_id", id).order("sort", { ascending: true }).order("created_at"),
    supabase.from("post_people").select("user_id").eq("post_id", id),
  ]);
  return {
    ...(post as Post),
    media: (media.data ?? []) as PostMedia[],
    people: ((people.data ?? []) as { user_id: string }[]).map((p) => p.user_id),
  };
}

/** Bytes stored in post media, for the admin storage meter. */
export async function getMediaUsage(): Promise<number> {
  const { supabase } = await getSession();
  const { data } = await supabase.from("media_usage").select("bytes").maybeSingle();
  return Number((data as { bytes: number } | null)?.bytes ?? 0);
}

export type TripIdeaView = TripIdea & { votes: number; voted: boolean; planned: boolean };

export type TripDetail = {
  trip: TripRow;
  items: TripItem[];
  optedOut: string[]; // user ids who can't make it
  travel: TripTravel[];
  ideas: TripIdeaView[];
  /** My own suggestions for this trip: everything pending, plus my last 5 reviewed. */
  mine: { pending: TripChangeRequest[]; reviewed: TripChangeRequest[] };
  /** Trip planners only: how many suggestions wait on this trip. */
  waiting: number;
};

/** A trip with everything shown on its page. Null when the slug doesn't exist. */
export async function getTripDetail(slug: string, userId: string, isPlanner = false): Promise<TripDetail | null> {
  const { supabase } = await getSession();
  const trip = (await getTrips()).find((t) => t.slug === slug);
  if (!trip) return null;

  const [items, optouts, travel, ideas, mineRes, waitingRes] = await Promise.all([
    supabase.from("trip_items").select("*").eq("trip_id", trip.id).order("sort", { ascending: true }).order("updated_at"),
    supabase.from("trip_optouts").select("user_id").eq("trip_id", trip.id),
    supabase.from("trip_travel").select("*").eq("trip_id", trip.id),
    supabase.from("trip_ideas").select("*").eq("trip_id", trip.id).order("created_at", { ascending: true }),
    // Always filtered to me: trip planners can read everyone's, but this list is "my suggestions".
    supabase.from("trip_change_requests").select("*").eq("trip_id", trip.id).eq("proposed_by", userId).order("created_at", { ascending: false }).limit(60),
    isPlanner
      ? supabase.from("trip_change_requests").select("id", { count: "exact", head: true }).eq("trip_id", trip.id).eq("status", "pending")
      : Promise.resolve({ count: 0, error: null }),
  ]);
  for (const r of [items, optouts, travel, ideas, mineRes]) if (r.error) throw r.error;
  const mineRows = (mineRes.data ?? []) as TripChangeRequest[];

  const ideaRows = (ideas.data ?? []) as TripIdea[];
  const votes = ideaRows.length
    ? await supabase.from("trip_idea_votes").select("idea_id, user_id").in("idea_id", ideaRows.map((i) => i.id))
    : { data: [] as { idea_id: string; user_id: string }[], error: null };
  if (votes.error) throw votes.error;
  const voteRows = (votes.data ?? []) as { idea_id: string; user_id: string }[];
  const itemRows = (items.data ?? []) as TripItem[];
  const planned = new Set(itemRows.map((i) => i.idea_id).filter((x): x is string => !!x));

  const ideaViews = ideaRows
    .map((i): TripIdeaView => {
      const mine = voteRows.filter((v) => v.idea_id === i.id);
      return { ...i, votes: mine.length, voted: mine.some((v) => v.user_id === userId), planned: planned.has(i.id) };
    })
    .sort((a, b) => b.votes - a.votes || a.created_at.localeCompare(b.created_at));

  return {
    trip,
    items: itemRows,
    optedOut: ((optouts.data ?? []) as { user_id: string }[]).map((o) => o.user_id),
    travel: (travel.data ?? []) as TripTravel[],
    ideas: ideaViews,
    mine: {
      pending: mineRows.filter((r) => r.status === "pending"),
      reviewed: mineRows
        .filter((r) => r.status !== "pending")
        .sort((a, b) => (b.reviewed_at ?? "").localeCompare(a.reviewed_at ?? ""))
        .slice(0, 5),
    },
    waiting: (waitingRes as { count: number | null }).count ?? 0,
  };
}

/** One trip's costs: every expense with its shares, every recorded payment, and the trip's currency. */
export async function getTripCosts(tripId: string, currency: string): Promise<TripCosts> {
  const { supabase } = await getSession();
  const [expenses, payments] = await Promise.all([
    supabase
      .from("trip_expenses")
      .select("id, description, amount_cents, paid_by, spent_on, created_by, created_at, trip_expense_shares(user_id, share_cents)")
      .eq("trip_id", tripId)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("trip_settlements").select("id, from_user, to_user, amount_cents, created_by, created_at").eq("trip_id", tripId).order("created_at", { ascending: false }),
  ]);
  if (expenses.error) throw expenses.error;
  if (payments.error) throw payments.error;
  type ExpenseRow = {
    id: string;
    description: string;
    amount_cents: number;
    paid_by: string;
    spent_on: string;
    created_by: string | null;
    created_at: string;
    trip_expense_shares: { user_id: string; share_cents: number }[];
  };
  type PaymentRow = { id: string; from_user: string; to_user: string; amount_cents: number; created_by: string | null; created_at: string };
  return {
    currency,
    expenses: ((expenses.data ?? []) as unknown as ExpenseRow[]).map((e) => ({
      id: e.id,
      description: e.description,
      amountCents: e.amount_cents,
      paidBy: e.paid_by,
      spentOn: e.spent_on,
      createdBy: e.created_by,
      createdAt: e.created_at,
      shares: (e.trip_expense_shares ?? []).map((s) => ({ userId: s.user_id, shareCents: s.share_cents })),
    })),
    payments: ((payments.data ?? []) as PaymentRow[]).map((p) => ({
      id: p.id,
      from: p.from_user,
      to: p.to_user,
      cents: p.amount_cents,
      createdBy: p.created_by,
      createdAt: p.created_at,
    })),
  };
}

export type ReviewEntry = { request: TripChangeRequest; proposer: string; view: ChangeView };
export type ReviewGroup = { trip: TripRow; entries: ReviewEntry[] };

/** The review queue for trip planners: pending requests oldest first, grouped by trip. */
export async function getReviewQueue(): Promise<ReviewGroup[]> {
  const { supabase } = await getSession();
  // Reject pending updates and deletes whose item has since been deleted, as the plan says.
  await supabase.rpc("sweep_trip_requests");

  const { data, error } = await supabase
    .from("trip_change_requests")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  if (error) throw error;
  const requests = (data ?? []) as TripChangeRequest[];
  if (requests.length === 0) return [];

  const itemIds = [...new Set(requests.map((r) => r.item_id).filter((x): x is string => !!x))];
  const [trips, members, items] = await Promise.all([
    getTrips(),
    getMembers(),
    itemIds.length
      ? supabase.from("trip_items").select("*").in("id", itemIds)
      : Promise.resolve({ data: [] as TripItem[], error: null }),
  ]);
  if (items.error) throw items.error;
  const itemById = new Map(((items.data ?? []) as TripItem[]).map((i) => [i.id, i]));
  const tripById = new Map(trips.map((t) => [t.id, t]));
  const name = (id: string) => members.find((m) => m.id === id)?.display_name ?? "Someone";

  const groups = new Map<string, ReviewGroup>();
  for (const r of requests) {
    const trip = tripById.get(r.trip_id);
    if (!trip) continue;
    const view = describeChange(r, {
      trip: { name: trip.name, destination: trip.destination, start_date: trip.start_date, end_date: trip.end_date, timezone: trip.timezone, summary: trip.summary },
      item: r.item_id ? (itemById.get(r.item_id) ?? null) : null,
    });
    const g = groups.get(trip.id) ?? { trip, entries: [] };
    g.entries.push({ request: r, proposer: name(r.proposed_by), view });
    groups.set(trip.id, g);
  }
  return [...groups.values()].sort((a, b) => a.entries[0].request.created_at.localeCompare(b.entries[0].request.created_at));
}

/** The signed-in member's own suggestions, newest first. (Row-level security means nobody else's can be read.) */
export async function getMySuggestions(userId: string): Promise<Suggestion[]> {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("suggestions")
    .select("*")
    .eq("created_by", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Suggestion[];
}

/** Admins: every suggestion, newest first. A non-admin only ever gets their own back from the database. */
export async function getAllSuggestions(): Promise<Suggestion[]> {
  const { supabase } = await getSession();
  const { data, error } = await supabase.from("suggestions").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Suggestion[];
}

/** Admins: how many suggestions are New and not yet opened, for the dot on "You" and the inbox link. */
export async function countNewSuggestions(): Promise<number> {
  const { supabase } = await getSession();
  const { count } = await supabase.from("suggestions").select("id", { count: "exact", head: true }).eq("status", "new").is("seen_at", null);
  return count ?? 0;
}


/** One trip as the Trips page shows it. */
export type TripSummary = {
  trip: TripRow;
  goingIds: string[]; // members going: everyone invited minus those who opted out, in join order
  notGoing: number;
  nextPlan: { id: string; title: string; startsAt: string; color: string } | null; // next upcoming meeting
  hasLodging: boolean;
  travelIn: number; // going members with at least one arrival or departure entered
  ideas: number;
  posts: number; // visible posts tagged to the trip
  coverUrl: string | null; // 1,200 px
  thumbUrl: string | null; // 200 px
};

/**
 * Every trip with the numbers its card needs. The queries run together and are combined here, so the page
 * waits for one round, not one per trip. Cover photos are signed in one batch.
 */
export async function getTripSummaries(now = new Date()): Promise<TripSummary[]> {
  const { supabase } = await getSession();
  const [trips, members, optouts, travel, lodging, ideas, plans, posts] = await Promise.all([
    getTrips(),
    getMembers(),
    supabase.from("trip_optouts").select("trip_id, user_id"),
    supabase.from("trip_travel").select("trip_id, user_id"),
    supabase.from("trip_items").select("trip_id").eq("kind", "lodging"),
    supabase.from("trip_ideas").select("trip_id"),
    supabase
      .from("plans")
      .select("id, title, starts_at, color, trip_id")
      .not("trip_id", "is", null)
      .neq("status", "cancelled")
      .gte("starts_at", now.toISOString())
      .order("starts_at", { ascending: true }),
    supabase.from("posts").select("trip_id").not("trip_id", "is", null).eq("hidden", false),
  ]);

  const group = <T extends { trip_id: string }>(rows: { data: unknown }): Map<string, T[]> => {
    const m = new Map<string, T[]>();
    for (const r of ((rows.data ?? []) as T[])) m.set(r.trip_id, [...(m.get(r.trip_id) ?? []), r]);
    return m;
  };
  const optoutsBy = group<{ trip_id: string; user_id: string }>(optouts);
  const travelBy = group<{ trip_id: string; user_id: string }>(travel);
  const lodgingBy = group<{ trip_id: string }>(lodging);
  const ideasBy = group<{ trip_id: string }>(ideas);
  const plansBy = group<{ id: string; title: string; starts_at: string; color: string; trip_id: string }>(plans);
  const postsBy = group<{ trip_id: string }>(posts);

  const signed = await signPaths(trips.flatMap((t) => (t.cover_path ? [t.cover_path, t.cover_path.replace(/\.jpg$/, "_thumb.jpg")] : [])));

  return trips.map((trip): TripSummary => {
    const out = new Set((optoutsBy.get(trip.id) ?? []).map((o) => o.user_id));
    const going = members.filter((m) => !out.has(m.id)).map((m) => m.id);
    const goingSet = new Set(going);
    const travelers = new Set((travelBy.get(trip.id) ?? []).map((t) => t.user_id).filter((id) => goingSet.has(id)));
    const next = plansBy.get(trip.id)?.[0] ?? null; // already soonest first
    const cover = trip.cover_path;
    return {
      trip,
      goingIds: going,
      notGoing: members.length - going.length,
      nextPlan: next ? { id: next.id, title: next.title, startsAt: next.starts_at, color: next.color } : null,
      hasLodging: (lodgingBy.get(trip.id)?.length ?? 0) > 0,
      travelIn: travelers.size,
      ideas: ideasBy.get(trip.id)?.length ?? 0,
      posts: postsBy.get(trip.id)?.length ?? 0,
      coverUrl: cover ? (signed[cover] ?? null) : null,
      thumbUrl: cover ? (signed[cover.replace(/\.jpg$/, "_thumb.jpg")] ?? signed[cover] ?? null) : null,
    };
  });
}
