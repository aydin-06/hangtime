export type Profile = {
  id: string;
  display_name: string;
  color: string;
  share_details: boolean;
  is_admin: boolean;
  is_trip_planner: boolean;
  avatar_path: string | null; // storage path of the profile photo, or null
  created_at: string;
  /** When they finished (or skipped through) the welcome steps. Null = still onboarding. (Absent before migration 0011.) */
  onboarded_at?: string | null;
};

/** A member plus a signed (one hour) URL for their photo, or null when they have none. */
export type MemberWithAvatar = Profile & { avatarUrl: string | null };

export type Hours = Record<string, [number, number][]> | null;

export type PlaceCategory =
  | "food"
  | "coffee"
  | "study"
  | "outdoors"
  | "sports"
  | "games"
  | "late_night"
  | "other";

export type Place = {
  id: string;
  name: string;
  description: string | null;
  category: PlaceCategory; // the main category: it sets the map icon
  categories: PlaceCategory[]; // every category, main first (the database keeps category = categories[0])
  indoor: boolean;
  min_group: number;
  max_group: number | null;
  hours: Hours;
  lat: number;
  lng: number;
  created_by: string | null;
  created_at: string;
};

export type Home = {
  user_id: string;
  label: string;
  lat: number;
  lng: number;
  updated_at: string;
};

export type RsvpResponse = "in" | "maybe" | "out";

export type PlanStatus = "proposed" | "confirmed" | "cancelled";

export type Plan = {
  id: string;
  title: string;
  description: string | null;
  place_id: string | null;
  custom_location: string | null;
  starts_at: string;
  ends_at: string;
  min_in: number;
  status: PlanStatus;
  created_via: "manual" | "bot";
  created_by: string;
  created_at: string;
  cancelled_at: string | null;
  trip_id: string | null; // set when the plan is a meeting about a trip
  color: string; // a key of PLAN_COLORS
  home_user_id: string | null; // set when the plan is held at a member's home pin
  place_prompt_done_at?: string | null; // set when the creator added the typed-in place or said "Don't add it"
};

/** A plan as the group calendar draws it. */
export type CalendarPlan = {
  id: string;
  title: string;
  startsAt: string; // ISO
  endsAt: string;
  status: "proposed" | "confirmed";
  color: string;
  minIn: number;
  inCount: number;
  where: string;
};

export type Rsvp = {
  plan_id: string;
  user_id: string;
  response: RsvpResponse;
};

export type PlanWithRsvps = Plan & { rsvps: Rsvp[] };

export type GroupPublic = {
  name: string;
  center_lat: number;
  center_lng: number;
  default_zoom: number;
};

export type ConflictRow = {
  id: string;
  user_id: string;
  starts_at: string;
  ends_at: string;
  label: string | null;
  source?: "manual" | "import";
  import_id?: string | null;
};

/** A connected calendar (an uploaded file or an auto-updating link). The link itself never leaves the server. */
export type CalendarImport = {
  id: string;
  kind: "file" | "feed";
  name: string;
  include_titles: boolean;
  last_attempt_at: string | null;
  last_synced_at: string | null;
  last_status: "pending" | "ok" | "error";
  last_error: string | null;
  failure_count: number;
  event_count: number;
  created_at: string;
};

export type BusyBlockRow = {
  id: string;
  user_id: string;
  day_of_week: number;
  start_min: number;
  end_min: number;
  label: string | null;
};

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type Post = {
  id: string;
  title: string;
  body: string;
  happened_on: string; // yyyy-MM-dd
  location_text: string | null;
  place_id: string | null;
  plan_id: string | null;
  trip_id: string | null; // set when the post is about a trip
  hidden: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type PostMedia = {
  id: string;
  post_id: string;
  kind: "image" | "video";
  storage_path: string;
  thumb_path: string | null;
  width: number | null;
  height: number | null;
  duration_s: number | null;
  bytes: number;
  sort: number;
};

export type PostFull = Post & { media: PostMedia[]; people: string[] };

export type TripItemKind = "lodging" | "itinerary" | "info";

export type TripItem = {
  id: string;
  trip_id: string;
  kind: TripItemKind;
  title: string;
  body: string | null;
  location: string | null;
  url: string | null;
  starts_at: string | null; // trip-local clock time, no zone: 2027-01-08T19:00:00
  ends_at: string | null;
  idea_id: string | null;
  sort: number;
  updated_by: string | null;
  updated_at: string;
};

export type TripTravelMode = "flight" | "car" | "other";

export type TripTravel = {
  id: string;
  trip_id: string;
  user_id: string;
  direction: "arriving" | "leaving";
  mode: TripTravelMode;
  carrier: string | null;
  number: string | null;
  from_place: string | null;
  to_place: string | null;
  departs_at: string | null; // local clock time as typed
  arrives_at: string | null;
  note: string | null;
  updated_at: string;
};

export type TripIdea = {
  id: string;
  trip_id: string;
  title: string;
  note: string | null;
  url: string | null;
  created_by: string;
  created_at: string;
};

export type TripChangeRequest = {
  id: string;
  trip_id: string;
  target: "trip" | "item";
  action: "create" | "update" | "delete";
  item_id: string | null;
  payload: Record<string, string | number | null>;
  status: "pending" | "approved" | "rejected";
  proposed_by: string;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
};

export type SuggestionStatus = "new" | "planned" | "done" | "resolved" | "declined";

export type Suggestion = {
  id: string;
  body: string;
  status: SuggestionStatus;
  admin_note: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  /** When an admin first opened it in the inbox; null until then. */
  seen_at: string | null;
};
