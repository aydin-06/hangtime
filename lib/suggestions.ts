import type { Suggestion, SuggestionStatus } from "@/lib/types";

export const BODY_MIN = 5;
export const BODY_MAX = 1000;
export const NOTE_MAX = 300;

export const STATUSES: SuggestionStatus[] = ["new", "planned", "done", "resolved", "declined"];

/** A New suggestion no admin has opened yet: the only kind that shows the "New" tag and counts toward the dot. */
export const isUnseen = (s: Pick<Suggestion, "status" | "seen_at">) => s.status === "new" && !s.seen_at;

/** The chip text for each status. "declined" reads "Not now". */
export const STATUS_LABEL: Record<SuggestionStatus, string> = {
  new: "New",
  planned: "Planned",
  done: "Done",
  resolved: "Resolved",
  declined: "Not now",
};

export type StatusFilter = "all" | SuggestionStatus;
export const FILTERS: StatusFilter[] = ["all", ...STATUSES];
export const FILTER_LABEL: Record<StatusFilter, string> = { all: "All", ...STATUS_LABEL };

/** A message for a suggestion that is too short or too long, or null when it is fine. */
export function bodyProblem(text: string): string | null {
  const n = text.trim().length;
  if (n < BODY_MIN) return `Write at least ${BODY_MIN} characters.`;
  if (n > BODY_MAX) return `Keep it under ${BODY_MAX.toLocaleString()} characters.`;
  return null;
}

/** How many suggestions are in each filter, for the inbox chips. */
export function statusCounts(list: Pick<Suggestion, "status">[]): Record<StatusFilter, number> {
  const out: Record<StatusFilter, number> = { all: list.length, new: 0, planned: 0, done: 0, resolved: 0, declined: 0 };
  for (const s of list) out[s.status]++;
  return out;
}

export function filterSuggestions<T extends Pick<Suggestion, "status">>(list: T[], filter: StatusFilter): T[] {
  return filter === "all" ? list : list.filter((s) => s.status === filter);
}

/** Newest first. */
export function newestFirst<T extends Pick<Suggestion, "created_at">>(list: T[]): T[] {
  return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** What the inbox's one-tap buttons save. "Done!" keeps a reply the admin typed, else replies "Done!". */
export function quickAction(kind: "done" | "resolved", currentNote: string): { status: SuggestionStatus; note: string | null } {
  const note = currentNote.trim();
  if (kind === "done") return { status: "done", note: note || "Done!" };
  return { status: "resolved", note: note || null }; // the reply is left exactly as it is
}
