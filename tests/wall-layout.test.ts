import { describe, expect, it } from "vitest";
import {
  CAPTION,
  GUTTER,
  TAG_PROTRUDE,
  NOTE,
  OVERLAP,
  columnCount,
  hasTape,
  hashId,
  layoutWall,
  nudgeFor,
  textHeight,
  type LayoutInput,
} from "@/lib/wall/layout";

const photo = (id: string, over: Partial<LayoutInput> = {}): LayoutInput => ({
  id,
  kind: "photo",
  size: "m",
  tilt: 0,
  aspect: 1,
  ...over,
});
const ids = (n: number) => Array.from({ length: n }, (_, i) => `piece-${i}`);

describe("columns", () => {
  it("is 2 below 640, 3 from 640, 4 from 1024", () => {
    expect(columnCount(390)).toBe(2);
    expect(columnCount(639)).toBe(2);
    expect(columnCount(640)).toBe(3);
    expect(columnCount(1023)).toBe(3);
    expect(columnCount(1024)).toBe(4);
    expect(columnCount(1280)).toBe(4);
  });
});

describe("placement", () => {
  it("fills columns left to right, then the shortest column", () => {
    const out = layoutWall(ids(4).map((id) => photo(id)), 390);
    expect(out.columns).toBe(2);
    expect(out.items.map((i) => i.column)).toEqual([0, 1, 0, 1]);
    // the third piece starts below the first, overlapping it by 16 px
    expect(out.items[2].y).toBeCloseTo(out.items[0].y + out.items[0].height - OVERLAP, 5);
  });

  it("sends the next piece to whichever column is shorter", () => {
    const tall = photo("tall", { aspect: 0.6 });
    const short = photo("short", { aspect: 1.8 });
    const out = layoutWall([tall, short, photo("next")], 390);
    expect(out.items[2].column).toBe(1); // the short one's column ends higher
  });

  it("sizes: m is a column, s is 70% of it, l spans two", () => {
    const w = 390;
    const colW = (w - GUTTER) / 2;
    const [m, s, l] = layoutWall(
      [photo("a"), photo("b", { size: "s" }), photo("c", { size: "l" })],
      w,
    ).items;
    expect(m.width).toBeCloseTo(colW, 0);
    expect(s.width).toBeCloseTo(colW * 0.7, 0);
    expect(l.width).toBeCloseTo(colW * 2 + GUTTER, 0);
  });

  it("an l piece goes below both columns it spans", () => {
    const out = layoutWall([photo("a", { aspect: 0.6 }), photo("b"), photo("c", { size: "l" })], 390);
    const [a, b, l] = out.items;
    expect(l.y).toBeCloseTo(Math.max(a.y + a.height, b.y + b.height) - OVERLAP, 5);
    expect(l.x).toBeGreaterThanOrEqual(0);
  });

  it("l falls back to one column wide where only one fits", () => {
    const out = layoutWall([photo("a", { size: "l" })], 300);
    expect(out.items[0].width).toBeLessThanOrEqual(300);
  });

  it("derives photo height from its aspect ratio", () => {
    const [sq, wide] = layoutWall([photo("a", { aspect: 1 }), photo("b", { aspect: 1.5 })], 390).items;
    expect(sq.height).toBeGreaterThan(wide.height);
  });

  it("stays inside the container at every width", () => {
    for (const w of [320, 390, 640, 768, 1024, 1280]) {
      const pieces = ids(30).map((id, i) => photo(id, { size: i % 5 === 0 ? "l" : i % 3 === 0 ? "s" : "m" }));
      for (const it of layoutWall(pieces, w).items) {
        expect(it.x).toBeGreaterThanOrEqual(0);
        expect(it.x + it.width).toBeLessThanOrEqual(w + 0.001);
      }
    }
  });
});

describe("overlap and stacking", () => {
  it("alternates which neighbour is on top within a column", () => {
    const out = layoutWall(ids(8).map((id) => photo(id)), 390);
    for (const col of [0, 1]) {
      const zs = out.items.filter((i) => i.column === col).map((i) => i.z);
      zs.forEach((z, i) => i > 0 && expect(z).not.toBe(zs[i - 1]));
    }
  });
});

describe("tags", () => {
  it("a tagged piece is always above the one before it, so its tag is never covered", () => {
    const list = ids(12).map((id, i) => photo(id, { tagged: i % 3 === 0 }));
    const out = layoutWall(list, 390);
    for (const it of out.items) {
      if (list.find((p) => p.id === it.id)!.tagged) expect(it.z).toBe(3);
    }
  });
});

describe("rotation, nudge and tape", () => {
  it("rotation is the piece's tilt, capped at 6", () => {
    const out = layoutWall([photo("a", { tilt: -4 }), photo("b", { tilt: 6 }), photo("c", { tilt: 30 })], 390);
    expect(out.items.map((i) => i.rotate)).toEqual([-4, 6, 6]);
  });

  it("the nudge is within 8 px and identical every time", () => {
    for (const id of ids(200)) {
      const n = nudgeFor(id);
      expect(Math.abs(n)).toBeLessThanOrEqual(8);
      expect(nudgeFor(id)).toBe(n);
    }
    expect(hashId("same")).toBe(hashId("same"));
    expect(new Set(ids(200).map(nudgeFor)).size).toBeGreaterThan(5); // actually varies
  });

  it("the layout is identical between renders", () => {
    const pieces = ids(12).map((id) => photo(id));
    expect(layoutWall(pieces, 390)).toEqual(layoutWall(pieces, 390));
  });

  it("tape goes on photos only, about a third of them, and never changes", () => {
    const list = ids(300);
    const taped = list.filter((id) => hasTape(id, "photo"));
    expect(taped.length).toBeGreaterThan(70);
    expect(taped.length).toBeLessThan(130);
    expect(list.every((id) => !hasTape(id, "video") && !hasTape(id, "note") && !hasTape(id, "caption"))).toBe(true);
    expect(list.filter((id) => hasTape(id, "photo"))).toEqual(taped);
  });
});

describe("text pieces", () => {
  const note = (id: string, text: string, over: Partial<LayoutInput> = {}): LayoutInput => ({
    id,
    kind: "note",
    size: "m",
    tilt: 0,
    text,
    ...over,
  });

  it("measures longer text taller, with whole-word wrapping", () => {
    const short = textHeight("note", "Dish at sunset", 180);
    const long = textHeight("note", "We hiked the whole loop and then got boba and sat on the lawn until it was dark", 180);
    expect(long).toBeGreaterThan(short);
    expect(textHeight("note", "word ".repeat(40), 180)).toBeGreaterThan(long);
  });

  it("handles one very long word and empty text without breaking", () => {
    expect(textHeight("note", "x".repeat(200), 180)).toBeGreaterThan(textHeight("note", "x", 180));
    expect(textHeight("caption", "", 180)).toBeGreaterThan(0);
  });

  it("keeps text clear of the 16 px overlap on both sides", () => {
    // the piece below overlaps by 16 px and may add a tag that sticks out 10 px
    expect(NOTE.padY).toBeGreaterThanOrEqual(OVERLAP + TAG_PROTRUDE);
    expect(CAPTION.padY).toBeGreaterThanOrEqual(OVERLAP + TAG_PROTRUDE);
  });

  it("a note always has room for its lines at 390, 768 and 1280", () => {
    const text = "A fairly long blurb about the day we all drove out to the coast and did nothing";
    for (const w of [390, 768, 1280]) {
      const out = layoutWall([note("n", text)], w);
      const perLine = Math.floor((out.items[0].width - NOTE.padX * 2) / NOTE.charW);
      const minLines = Math.ceil(text.length / perLine);
      expect(out.items[0].height).toBeGreaterThanOrEqual(minLines * NOTE.line + NOTE.padY * 2);
    }
  });

  it("reserves room for the date tag on a tagged text piece", () => {
    expect(textHeight("note", "hi", 180, true)).toBeGreaterThan(textHeight("note", "hi", 180, false));
  });
});

describe("the whole wall", () => {
  it("is empty for no pieces", () => {
    expect(layoutWall([], 390).items).toEqual([]);
  });
  it("reports a height that contains every piece", () => {
    const out = layoutWall(ids(20).map((id) => photo(id)), 1280);
    for (const it of out.items) expect(it.y + it.height).toBeLessThanOrEqual(out.height);
  });
});
