import { describe, expect, it } from "vitest";
import { isExcerpt, matchesPost } from "@/lib/curation/excerpt";

const SOURCE =
  "We drove out to Lake Lag at sunset. Fire pit, round two. Someone remembered blankets this time, which changed everything. Maya burned the marshmallows again.";

describe("isExcerpt", () => {
  it("accepts a verbatim passage", () => {
    expect(isExcerpt("Fire pit, round two. Someone remembered blankets this time", SOURCE)).toBe(true);
  });
  it("accepts a whole source", () => {
    expect(isExcerpt(SOURCE, SOURCE)).toBe(true);
  });
  it("accepts two passages joined by an ellipsis, in order", () => {
    expect(isExcerpt("We drove out to Lake Lag … Maya burned the marshmallows again.", SOURCE)).toBe(true);
  });
  it("allows a trailing ellipsis, and a leading one", () => {
    expect(isExcerpt("Fire pit, round two. Someone remembered…", SOURCE)).toBe(true);
    expect(isExcerpt("…which changed everything. Maya burned", SOURCE)).toBe(true);
  });
  it("allows one dropped trailing punctuation mark", () => {
    expect(isExcerpt("Maya burned the marshmallows again", SOURCE)).toBe(true);
    expect(isExcerpt("Fire pit, round two", SOURCE)).toBe(true);
  });
  it("collapses whitespace in both", () => {
    expect(isExcerpt("Fire   pit,\n round two.", "Fire pit,  round\ntwo. And more words here")).toBe(true);
  });

  // The three cases the plan says must all be rejected
  it("rejects a candidate with one changed word", () => {
    expect(isExcerpt("Fire pit, round three. Someone remembered blankets this time", SOURCE)).toBe(false);
    expect(isExcerpt("Fire pit, round two. Somebody remembered blankets this time", SOURCE)).toBe(false);
  });
  it("rejects reordered segments", () => {
    expect(isExcerpt("Maya burned the marshmallows again. … We drove out to Lake Lag", SOURCE)).toBe(false);
  });
  it("rejects a segment shorter than three words", () => {
    expect(isExcerpt("Fire pit", SOURCE)).toBe(false);
    expect(isExcerpt("We drove out to Lake Lag … Fire pit", SOURCE)).toBe(false);
  });

  it("is case-sensitive", () => {
    expect(isExcerpt("fire pit, round two", SOURCE)).toBe(false);
  });
  it("rejects added punctuation or words", () => {
    expect(isExcerpt("Fire pit, round two!", SOURCE)).toBe(false);
    expect(isExcerpt("Fire pit, round two. Honestly", SOURCE)).toBe(false);
  });
  it("rejects a repeated segment that appears only once in the source", () => {
    expect(isExcerpt("Fire pit, round two … Fire pit, round two", SOURCE)).toBe(false);
  });
  it("rejects stray or doubled ellipses and empties", () => {
    expect(isExcerpt("Fire pit, round two ……Maya burned the marshmallows", SOURCE)).toBe(false);
    expect(isExcerpt("…", SOURCE)).toBe(false);
    expect(isExcerpt("", SOURCE)).toBe(false);
    expect(isExcerpt("Fire pit, round two", "")).toBe(false);
  });
  it("does not treat three dots as an ellipsis", () => {
    expect(isExcerpt("We drove out to Lake Lag ... Maya burned the marshmallows", SOURCE)).toBe(false);
  });
});

describe("matchesPost (out-of-date check)", () => {
  const title = "Lake Lag";
  it("accepts a short title copied whole, even under three words", () => {
    expect(matchesPost("Lake Lag", title, SOURCE)).toBe(true);
  });
  it("accepts an excerpt of the description", () => {
    expect(matchesPost("Fire pit, round two. Someone remembered blankets", title, SOURCE)).toBe(true);
  });
  it("flags text that no longer appears after the post was edited", () => {
    const edited = SOURCE.replace("blankets", "a tent");
    expect(matchesPost("Fire pit, round two. Someone remembered blankets this time", title, edited)).toBe(false);
  });
  it("flags a caption whose title was renamed", () => {
    expect(matchesPost("Lake Lag", "Lake Lagunita", "")).toBe(false);
  });
});

import { firstSentence } from "@/lib/curation/excerpt";

describe("firstSentence (blurb fallback)", () => {
  it("returns the first sentence verbatim", () => {
    expect(firstSentence("We drove out to Lake Lag at sunset. Fire pit, round two.")).toBe(
      "We drove out to Lake Lag at sunset.",
    );
  });
  it("cuts a long sentence at a word boundary under 140 characters, with an ellipsis", () => {
    const long = "word ".repeat(60).trim() + ".";
    const out = firstSentence(long);
    expect(out.length).toBeLessThanOrEqual(140);
    expect(out.endsWith("…")).toBe(true);
    expect(isExcerpt(out, long)).toBe(true);
  });
  it("returns an empty string when there is no usable passage", () => {
    expect(firstSentence("")).toBe("");
    expect(firstSentence("Too short.")).toBe(""); // under three words
  });
  it("uses the whole text when there is no sentence end", () => {
    expect(firstSentence("fog won and tacos made up for it")).toBe("fog won and tacos made up for it");
  });
});
