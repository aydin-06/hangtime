import { describe, expect, it } from "vitest";
import {
  ACCEPT,
  LIMITS,
  checkCounts,
  checkStorage,
  checkVideo,
  extFor,
  fitWithin,
  formatBytes,
  kindOf,
  mediaPath,
  pathBelongsToPost,
  thumbPath,
} from "@/lib/media/limits";

const MB = 1024 * 1024;
const POST = "11111111-2222-3333-4444-555555555555";

describe("photo sizing", () => {
  it("scales the long edge down to 2000 and keeps the ratio", () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3000, 4000, 2000)).toEqual({ width: 1500, height: 2000 });
  });
  it("never scales up and never returns zero", () => {
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(10000, 2, 2000)).toEqual({ width: 2000, height: 1 });
  });
  it("makes a 600px thumbnail", () => {
    expect(fitWithin(2000, 1500, LIMITS.thumbEdge)).toEqual({ width: 600, height: 450 });
  });
});

describe("video limits", () => {
  it("accepts a normal clip", () => {
    expect(checkVideo(20 * MB, 30)).toBeNull();
    expect(checkVideo(50 * MB, 60)).toBeNull();
  });
  it("refuses an over-size video and states the limit and the actual size", () => {
    const msg = checkVideo(72 * MB, 10)!;
    expect(msg).toContain("72 MB");
    expect(msg).toContain("50 MB");
  });
  it("refuses an over-length video and states the limit and the actual length", () => {
    const msg = checkVideo(10 * MB, 95)!;
    expect(msg).toContain("1:35");
    expect(msg).toContain("60 seconds");
  });
});

describe("counts", () => {
  it("allows up to 10 items and 2 videos", () => {
    expect(checkCounts({ videos: 0, total: 9 }, "image")).toBeNull();
    expect(checkCounts({ videos: 0, total: 10 }, "image")).toMatch(/up to 10/);
    expect(checkCounts({ videos: 1, total: 3 }, "video")).toBeNull();
    expect(checkCounts({ videos: 2, total: 3 }, "video")).toMatch(/up to 2 videos/);
  });
});

describe("types and paths", () => {
  it("accepts exactly the six types the plan lists", () => {
    expect(ACCEPT.split(",").sort()).toEqual(
      ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"].sort(),
    );
    expect(kindOf("image/jpeg")).toBe("image");
    expect(kindOf("video/quicktime")).toBe("video");
    expect(kindOf("image/heic")).toBeNull();
    expect(kindOf("application/pdf")).toBeNull();
  });
  it("builds storage paths under the post's folder", () => {
    expect(mediaPath(POST, "abc", extFor("video/quicktime"))).toBe(`posts/${POST}/abc.mov`);
    expect(thumbPath(POST, "abc")).toBe(`posts/${POST}/abc_thumb.jpg`);
    expect(extFor("image/png")).toBe("jpg");
  });
  it("only accepts paths directly inside that post's folder", () => {
    expect(pathBelongsToPost(`posts/${POST}/abc.jpg`, POST)).toBe(true);
    expect(pathBelongsToPost(`posts/${POST}/abc_thumb.jpg`, POST)).toBe(true);
    expect(pathBelongsToPost(`posts/other/abc.jpg`, POST)).toBe(false);
    expect(pathBelongsToPost(`posts/${POST}/../x/abc.jpg`, POST)).toBe(false);
    expect(pathBelongsToPost(`posts/${POST}/sub/abc.jpg`, POST)).toBe(false);
    expect(pathBelongsToPost(`elsewhere/${POST}/abc.jpg`, POST)).toBe(false);
  });
});

describe("storage cap", () => {
  it("refuses uploads that would pass 900 MB", () => {
    expect(checkStorage(100 * MB, 10 * MB)).toBeNull();
    expect(checkStorage(895 * MB, 10 * MB)).toMatch(/almost full/);
  });
  it("formats sizes", () => {
    expect(formatBytes(1500)).toBe("1 KB");
    expect(formatBytes(3.5 * MB)).toBe("3.5 MB");
    expect(formatBytes(72 * MB)).toBe("72 MB");
  });
});
