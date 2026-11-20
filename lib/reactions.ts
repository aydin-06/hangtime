// The five Scrapbook reactions. This list is the one source for the database check, the buttons and the
// wall arranging, so a change here is a change everywhere (the SQL check in migration 0012 matches it).

export const REACTIONS = [
  { key: "heart", emoji: "❤️", label: "Love" },
  { key: "fire", emoji: "🔥", label: "Fire" },
  { key: "laugh", emoji: "😂", label: "Funny" },
  { key: "shaka", emoji: "🤙", label: "Shaka" },
  { key: "aww", emoji: "🥹", label: "Aww" },
] as const;

export type ReactionKey = (typeof REACTIONS)[number]["key"];
export const REACTION_KEYS = REACTIONS.map((r) => r.key) as ReactionKey[];
export const isReactionKey = (v: unknown): v is ReactionKey => typeof v === "string" && (REACTION_KEYS as string[]).includes(v);
export const reactionInfo = (key: ReactionKey) => REACTIONS.find((r) => r.key === key)!;

/** The wall shows a badge on a post only from this many reactions. */
export const WALL_BADGE_MIN = 3;

/** A person and the reactions they gave a post, in the order of the list above. */
export type ReactionPerson = { userId: string; reactions: ReactionKey[] };

/** Everything the reaction row needs for one post. `people` is ordered by who reacted first. */
export type ReactionSummary = {
  counts: Record<ReactionKey, number>;
  mine: ReactionKey[];
  people: ReactionPerson[];
};

export type ReactionRow = { post_id: string; user_id: string; reaction: string; created_at: string };

const zeroCounts = (): Record<ReactionKey, number> => ({ heart: 0, fire: 0, laugh: 0, shaka: 0, aww: 0 });
export const emptySummary = (): ReactionSummary => ({ counts: zeroCounts(), mine: [], people: [] });

const byListOrder = (a: ReactionKey, b: ReactionKey) => REACTION_KEYS.indexOf(a) - REACTION_KEYS.indexOf(b);

/** Groups reaction rows by post. Rows with an unknown reaction are ignored. */
export function summarize(rows: ReactionRow[], me: string): Map<string, ReactionSummary> {
  const out = new Map<string, ReactionSummary>();
  const ordered = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const r of ordered) {
    if (!isReactionKey(r.reaction)) continue;
    let s = out.get(r.post_id);
    if (!s) out.set(r.post_id, (s = emptySummary()));
    s.counts[r.reaction] += 1;
    if (r.user_id === me) s.mine.push(r.reaction);
    const person = s.people.find((p) => p.userId === r.user_id);
    if (person) person.reactions.push(r.reaction);
    else s.people.push({ userId: r.user_id, reactions: [r.reaction] });
  }
  for (const s of out.values()) {
    s.mine.sort(byListOrder);
    for (const p of s.people) p.reactions.sort(byListOrder);
  }
  return out;
}

/** The summary after the viewer adds or removes one reaction (the button's instant, optimistic update). */
export function toggleReaction(s: ReactionSummary, me: string, key: ReactionKey): ReactionSummary {
  const had = s.mine.includes(key);
  const counts = { ...s.counts, [key]: Math.max(0, s.counts[key] + (had ? -1 : 1)) };
  const mine = (had ? s.mine.filter((k) => k !== key) : [...s.mine, key]).sort(byListOrder);
  let people = s.people.map((p) => ({ ...p, reactions: [...p.reactions] }));
  const me_ = people.find((p) => p.userId === me);
  if (had && me_) {
    me_.reactions = me_.reactions.filter((k) => k !== key);
    people = people.filter((p) => p.reactions.length > 0);
  } else if (!had) {
    if (me_) me_.reactions = [...me_.reactions, key].sort(byListOrder);
    else people.push({ userId: me, reactions: [key] });
  }
  return { counts, mine, people };
}

export const totalReactions = (s: Pick<ReactionSummary, "counts">) => REACTION_KEYS.reduce((n, k) => n + s.counts[k], 0);

/** How many different people reacted (not how many reactions). */
export const peopleWhoReacted = (s: Pick<ReactionSummary, "people">) => s.people.length;

/** The reaction with the most votes; a tie goes to the one earlier in the list. Null when there are none. */
export function topReaction(s: Pick<ReactionSummary, "counts">): ReactionKey | null {
  let best: ReactionKey | null = null;
  for (const k of REACTION_KEYS) if (s.counts[k] > 0 && (best === null || s.counts[k] > s.counts[best])) best = k;
  return best;
}

/** "Love", "Love, 4" or "Love, 4, you reacted": the accessible name of a reaction button. */
export function reactionButtonLabel(key: ReactionKey, count: number, mine: boolean): string {
  const { label } = reactionInfo(key);
  return count > 0 ? `${label}, ${count}${mine ? ", you reacted" : ""}` : label;
}

/** "1 person reacted", "7 people reacted". */
export const peopleLine = (n: number) => `${n} ${n === 1 ? "person" : "people"} reacted`;

/** The small badge on a wall piece: the top reaction and the total, only from three reactions. */
export function wallBadge(s: ReactionSummary): { emoji: string; total: number } | null {
  const total = totalReactions(s);
  const top = topReaction(s);
  return top && total >= WALL_BADGE_MIN ? { emoji: reactionInfo(top).emoji, total } : null;
}
