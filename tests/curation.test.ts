import { describe, expect, it } from "vitest";
import {
  buildArrangePrompt,
  mergePinned,
  validateArrangement,
  MAX_PIECES,
  type PostSource,
} from "@/lib/curation/arrange";
import { isSentenceSubset, splitSentences } from "@/lib/curation/sentences";
import { ARRANGE_SYSTEM_PROMPT } from "@/lib/curation/prompts";

const POST: PostSource = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Sunset walk at the Dish",
  description: "We walked the whole loop. Nobody turned back and the sky did its thing right on time.",
  date: "2026-11-14",
  location: "The Dish",
  media: [
    { id: "m1", kind: "image", width: 800, height: 600 },
    { id: "m2", kind: "video", width: 1280, height: 720 },
  ],
};
const OTHER: PostSource = { ...POST, id: "22222222-2222-4222-8222-222222222222", media: [{ id: "m3", kind: "image", width: null, height: null }] };
const piece = (over: Record<string, unknown>) => ({ postId: POST.id, kind: "photo", mediaId: "m1", text: null, size: "m", tilt: 2, ...over });
const run = (pieces: unknown[], posts = [POST, OTHER], taken: string[] = []) => validateArrangement({ pieces }, posts, taken);

describe("validateArrangement", () => {
  it("keeps valid photos, videos and excerpted text", () => {
    const out = run([
      piece({}),
      piece({ kind: "video", mediaId: "m2", tilt: -3 }),
      piece({ kind: "caption", mediaId: null, text: "We walked the whole loop." }),
      piece({ kind: "note", mediaId: null, text: "Nobody turned back and the sky did its thing" }),
    ]);
    expect(out.pieces).toHaveLength(4);
    expect(out.dropped).toBe(0);
  });

  it("drops text that is not an exact excerpt", () => {
    const out = run([
      piece({ kind: "caption", mediaId: null, text: "We walked the entire loop." }), // one word changed
      piece({ kind: "caption", mediaId: null, text: "Nobody turned back. We walked the whole loop." }), // reordered
      piece({ kind: "caption", mediaId: null, text: "We walked" }), // two words
      piece({ kind: "note", mediaId: null, text: "Best day ever with the whole group" }), // invented
    ]);
    expect(out.pieces).toEqual([]);
    expect(out.dropped).toBe(4);
  });

  it("accepts a short title copied whole", () => {
    const short = { ...POST, title: "Lake Lag" };
    const out = validateArrangement({ pieces: [piece({ kind: "caption", mediaId: null, text: "Lake Lag" })] }, [short]);
    expect(out.pieces).toHaveLength(1);
  });

  it("drops unknown posts, unknown media, mismatched media and wrong kinds", () => {
    const out = run([
      piece({ postId: "99999999-9999-4999-8999-999999999999" }),
      piece({ mediaId: "nope" }),
      piece({ mediaId: "m3" }), // belongs to another post
      piece({ kind: "video", mediaId: "m1" }), // an image used as a video
      piece({ kind: "sticker" }),
    ]);
    expect(out.pieces).toEqual([]);
    expect(out.dropped).toBe(5);
  });

  it("drops out-of-range sizes and tilts, and rounds fractional tilts", () => {
    const out = run([piece({ size: "xl" }), piece({ tilt: 9 }), piece({ tilt: -7 }), piece({ tilt: 2.6 })]);
    expect(out.pieces).toHaveLength(1);
    expect(out.pieces[0].tilt).toBe(3);
    expect(out.dropped).toBe(3);
  });

  it("limits text length: notes 160, captions 60", () => {
    const longPost = { ...POST, description: "word ".repeat(80).trim() };
    const out = validateArrangement(
      { pieces: [piece({ kind: "caption", mediaId: null, text: "word ".repeat(15).trim() }), piece({ kind: "note", mediaId: null, text: "word ".repeat(15).trim() })] },
      [longPost],
    );
    expect(out.pieces.map((p) => p.kind)).toEqual(["note"]); // 74 chars: too long for a caption
  });

  it("allows at most four pieces per post and 60 overall", () => {
    const many = Array.from({ length: 6 }, (_, i) => piece({ kind: "caption", mediaId: null, text: "We walked the whole loop.", tilt: i - 3 }));
    expect(run(many).pieces).toHaveLength(4);

    const posts = Array.from({ length: 80 }, (_, i) => ({ ...POST, id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}` }));
    const wide = posts.map((p) => piece({ postId: p.id, mediaId: null, kind: "caption", text: "We walked the whole loop." }));
    expect(validateArrangement({ pieces: wide }, posts).pieces).toHaveLength(MAX_PIECES);
  });

  it("never uses one photo twice, or one already on a pinned piece", () => {
    expect(run([piece({}), piece({})]).pieces).toHaveLength(1);
    expect(run([piece({})], [POST], ["m1"]).pieces).toHaveLength(0);
  });

  it("returns nothing for garbage", () => {
    for (const bad of [null, "text", { pieces: "no" }, { pieces: [{ postId: 1 }] }, []]) {
      expect(validateArrangement(bad, [POST]).pieces).toEqual([]);
    }
  });
});

describe("mergePinned", () => {
  const cur = (...flags: boolean[]) => flags.map((pinned, i) => ({ id: `c${i}`, pinned }));
  const names = (m: ReturnType<typeof mergePinned<string>>) => m.map((s) => (s.kind === "pinned" ? s.id : (s as { piece: string }).piece));

  it("keeps pinned pieces at their current positions", () => {
    const out = mergePinned(cur(false, true, false, false, true), ["a", "b", "c", "d", "e"]);
    expect(names(out)).toEqual(["a", "c1", "b", "c", "c4", "d", "e"]);
    expect(out[1]).toEqual({ kind: "pinned", id: "c1" });
    expect(out[4]).toEqual({ kind: "pinned", id: "c4" });
    expect(out).toHaveLength(7);
  });

  it("fills every other slot with the new pieces in order", () => {
    const out = mergePinned(cur(true, false, false), ["a", "b"]);
    expect(names(out)).toEqual(["c0", "a", "b"]);
  });

  it("clamps pinned pieces when the new wall is shorter, never dropping one", () => {
    const out = mergePinned(cur(false, false, false, false, false, true), ["a"]);
    expect(out).toHaveLength(2);
    expect(out.filter((s) => s.kind === "pinned")).toHaveLength(1);
  });

  it("works with nothing pinned or nothing arranged", () => {
    expect(names(mergePinned(cur(false, false), ["a", "b"]))).toEqual(["a", "b"]);
    expect(names(mergePinned(cur(true, true), []))).toEqual(["c0", "c1"]);
  });
});

describe("isSentenceSubset (Shorten)", () => {
  const original = "We walked the whole loop. Nobody turned back. The sky did its thing right on time! Tacos after.";
  it("accepts some of the author's sentences, in order", () => {
    expect(isSentenceSubset("We walked the whole loop. The sky did its thing right on time!", original)).toBe(true);
    expect(isSentenceSubset("Tacos after.", original)).toBe(true);
  });
  it("rejects a changed word", () => {
    expect(isSentenceSubset("We hiked the whole loop.", original)).toBe(false);
  });
  it("rejects reordered sentences", () => {
    expect(isSentenceSubset("Tacos after. We walked the whole loop.", original)).toBe(false);
  });
  it("rejects invented sentences, merged sentences and unchanged copies", () => {
    expect(isSentenceSubset("We walked the whole loop. It was great.", original)).toBe(false);
    expect(isSentenceSubset("We walked the whole loop. Nobody turned back.", "We walked the whole loop. Nobody turned back.")).toBe(false);
    expect(isSentenceSubset(original, original)).toBe(false);
    expect(isSentenceSubset("", original)).toBe(false);
  });
  it("splits sentences and line breaks", () => {
    expect(splitSentences("One two. Three four!\nFive six")).toEqual(["One two.", "Three four!", "Five six"]);
  });
});

describe("what is sent to the model", () => {
  it("contains text and media metadata only", () => {
    const prompt = buildArrangePrompt([POST], [{ postId: POST.id, kind: "caption", mediaId: null, text: "hi there friend" }]);
    const data = JSON.parse(prompt);
    expect(data.posts[0].media).toEqual([
      { id: "m1", kind: "photo", aspectRatio: 1.33 },
      { id: "m2", kind: "video", aspectRatio: 1.78 },
    ]);
    expect(prompt).not.toMatch(/storage|signed|https?:|\.jpg|\.mp4/);
  });
  it("uses the plan's system prompt", () => {
    expect(ARRANGE_SYSTEM_PROMPT).toContain("Never invent content.");
    expect(ARRANGE_SYSTEM_PROMPT).toContain("at most one \"l\" in every six pieces");
  });
});
