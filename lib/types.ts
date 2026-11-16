export type Profile = {
  id: string;
  display_name: string;
  color: string;
  share_details: boolean;
  is_admin: boolean;
  is_trip_planner: boolean;
  created_at: string;
};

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
  category: PlaceCategory;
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
