import { describe, expect, it } from "vitest";
import { AVATAR_ACCEPT, AVATAR_PX, avatarPath, centeredSquare, isAvatarPathOf, isAvatarType } from "@/lib/avatar";

const ME = "11111111-2222-3333-4444-555555555555";
const OTHER = "99999999-8888-7777-6666-555555555555";

describe("centeredSquare", () => {
  it("crops a landscape photo to its middle", () => {
    expect(centeredSquare(4000, 3000)).toEqual({ sx: 500, sy: 0, size: 3000 });
  });
  it("crops a portrait photo to its middle", () => {
    expect(centeredSquare(3000, 4000)).toEqual({ sx: 0, sy: 500, size: 3000 });
  });
  it("leaves a square alone and handles odd sizes", () => {
    expect(centeredSquare(500, 500)).toEqual({ sx: 0, sy: 0, size: 500 });
    expect(centeredSquare(101, 50)).toEqual({ sx: 25, sy: 0, size: 50 });
  });
});

describe("types and paths", () => {
  it("accepts JPEG, PNG and WebP only, and makes 256 px photos", () => {
    expect(AVATAR_ACCEPT.split(",").sort()).toEqual(["image/jpeg", "image/png", "image/webp"]);
    expect(isAvatarType("image/png")).toBe(true);
    expect(isAvatarType("image/gif")).toBe(false);
    expect(isAvatarType("video/mp4")).toBe(false);
    expect(AVATAR_PX).toBe(256);
  });
  it("puts a photo in the member's own folder as a jpg", () => {
    expect(avatarPath(ME, "abc-123")).toBe(`avatars/${ME}/abc-123.jpg`);
  });
  it("only recognises a path inside that member's own folder", () => {
    expect(isAvatarPathOf(avatarPath(ME, "abc"), ME)).toBe(true);
    expect(isAvatarPathOf(avatarPath(OTHER, "abc"), ME)).toBe(false);
    expect(isAvatarPathOf(`avatars/${ME}/../${OTHER}/x.jpg`, ME)).toBe(false);
    expect(isAvatarPathOf(`avatars/${ME}/sub/x.jpg`, ME)).toBe(false);
    expect(isAvatarPathOf(`posts/${ME}/x.jpg`, ME)).toBe(false);
    expect(isAvatarPathOf(`avatars/${ME}/x.png`, ME)).toBe(false);
  });
});
