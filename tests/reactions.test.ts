import { describe, expect, it } from "vitest";
import {
  REACTIONS,
  emptySummary,
  isReactionKey,
  peopleLine,
  peopleWhoReacted,
  reactionButtonLabel,
  summarize,
  toggleReaction,
  topReaction,
  totalReactions,
  wallBadge,
  type ReactionRow,
} from "@/lib/reactions";

const row = (post: string, user: string, reaction: string, at: string): ReactionRow => ({ post_id: post, user_id: user, reaction, created_at: at });

describe("the five reactions", () => {
  it("are heart, fire, laugh, shaka and aww, in that order", () => {
    expect(REACTIONS.map((r) => r.key)).toEqual(["heart", "fire", "laugh", "shaka", "aww"]);
    expect(REACTIONS.map((r) => r.label)).toEqual(["Love", "Fire", "Funny", "Shaka", "Aww"]);
  });
  it("knows what is a reaction", () => {
    expect(isReactionKey("fire")).toBe(true);
    expect(isReactionKey("bogus")).toBe(false);
    expect(isReactionKey(undefined)).toBe(false);
  });
});

describe("summarize", () => {
  const rows = [
    row("p1", "ann", "heart", "2026-11-01T10:00:00Z"),
    row("p1", "bo", "fire", "2026-11-01T10:05:00Z"),
    row("p1", "ann", "fire", "2026-11-01T10:10:00Z"),
    row("p1", "cy", "heart", "2026-11-01T10:15:00Z"),
    row("p2", "bo", "aww", "2026-11-02T10:00:00Z"),
    row("p1", "bo", "not-a-reaction", "2026-11-03T10:00:00Z"),
  ];
  const m = summarize(rows, "ann");
  it("counts each reaction per post and ignores unknown ones", () => {
    expect(m.get("p1")?.counts).toEqual({ heart: 2, fire: 2, laugh: 0, shaka: 0, aww: 0 });
    expect(m.get("p2")?.counts.aww).toBe(1);
    expect(totalReactions(m.get("p1")!)).toBe(4);
  });
  it("lists the viewer's own reactions", () => {
    expect(m.get("p1")?.mine).toEqual(["heart", "fire"]);
    expect(m.get("p2")?.mine).toEqual([]);
  });
  it("counts different people, ordered by who reacted first", () => {
    expect(peopleWhoReacted(m.get("p1")!)).toBe(3);
    expect(m.get("p1")?.people.map((p) => p.userId)).toEqual(["ann", "bo", "cy"]);
    expect(m.get("p1")?.people[0].reactions).toEqual(["heart", "fire"]);
  });
  it("has nothing for a post with no reactions", () => {
    expect(m.get("p3")).toBeUndefined();
  });
});

describe("toggleReaction", () => {
  it("adds a reaction and a new person", () => {
    const s = toggleReaction(emptySummary(), "me", "shaka");
    expect(s.counts.shaka).toBe(1);
    expect(s.mine).toEqual(["shaka"]);
    expect(s.people).toEqual([{ userId: "me", reactions: ["shaka"] }]);
  });
  it("lets a person add more than one reaction, each only once", () => {
    let s = toggleReaction(emptySummary(), "me", "fire");
    s = toggleReaction(s, "me", "heart");
    expect(s.mine).toEqual(["heart", "fire"]);
    expect(peopleWhoReacted(s)).toBe(1);
    expect(totalReactions(s)).toBe(2);
  });
  it("takes a reaction back, and the person goes with their last one", () => {
    let s = toggleReaction(emptySummary(), "me", "fire");
    s = toggleReaction(s, "me", "fire");
    expect(s).toEqual(emptySummary());
  });
  it("leaves other people's reactions alone", () => {
    const base = summarize([row("p", "ann", "heart", "2026-11-01T10:00:00Z")], "me").get("p")!;
    const after = toggleReaction(base, "me", "heart");
    expect(after.counts.heart).toBe(2);
    expect(after.people.map((p) => p.userId)).toEqual(["ann", "me"]);
    const back = toggleReaction(after, "me", "heart");
    expect(back.counts.heart).toBe(1);
    expect(back.people.map((p) => p.userId)).toEqual(["ann"]);
  });
  it("does not change the summary it was given", () => {
    const s = emptySummary();
    toggleReaction(s, "me", "aww");
    expect(s).toEqual(emptySummary());
  });
});

describe("wording and badges", () => {
  it("names a button for screen readers", () => {
    expect(reactionButtonLabel("heart", 4, true)).toBe("Love, 4, you reacted");
    expect(reactionButtonLabel("heart", 4, false)).toBe("Love, 4");
    expect(reactionButtonLabel("fire", 0, false)).toBe("Fire");
  });
  it("says how many people reacted", () => {
    expect(peopleLine(1)).toBe("1 person reacted");
    expect(peopleLine(7)).toBe("7 people reacted");
  });
  it("finds the top reaction, ties going to the earlier one in the list", () => {
    expect(topReaction(emptySummary())).toBeNull();
    const s = summarize(
      [row("p", "a", "fire", "1"), row("p", "b", "fire", "2"), row("p", "c", "heart", "3"), row("p", "d", "heart", "4"), row("p", "e", "aww", "5")],
      "a",
    ).get("p")!;
    expect(topReaction(s)).toBe("heart");
  });
  it("shows a wall badge only from three reactions", () => {
    const two = summarize([row("p", "a", "heart", "1"), row("p", "b", "heart", "2")], "a").get("p")!;
    expect(wallBadge(two)).toBeNull();
    const three = summarize([row("p", "a", "heart", "1"), row("p", "b", "heart", "2"), row("p", "c", "fire", "3")], "a").get("p")!;
    expect(wallBadge(three)).toEqual({ emoji: "❤️", total: 3 });
    expect(wallBadge(emptySummary())).toBeNull();
  });
});
