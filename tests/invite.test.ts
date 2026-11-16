import { describe, expect, it } from "vitest";
import { buildInviteMessage } from "@/lib/invite";

const base = { groupName: "Goonbeams", appName: "Hangtime", siteUrl: "https://hangtime-lime.vercel.app", code: "ABCD-1234" };

describe("buildInviteMessage", () => {
  it("puts the login link and the invite code in one message", () => {
    const m = buildInviteMessage(base);
    expect(m).toContain("https://hangtime-lime.vercel.app/login");
    expect(m).toContain("ABCD-1234");
    expect(m).toContain("Goonbeams");
    expect(m.split("\n")).toHaveLength(5);
  });
  it("links to the login screen without doubling slashes", () => {
    expect(buildInviteMessage({ ...base, siteUrl: "https://x.app/" })).toContain("https://x.app/login");
    expect(buildInviteMessage({ ...base, siteUrl: "https://x.app///" })).not.toContain("//login");
  });
  it("uses the current code each time", () => {
    expect(buildInviteMessage({ ...base, code: "NEW-CODE" })).toContain("NEW-CODE");
    expect(buildInviteMessage({ ...base, code: "NEW-CODE" })).not.toContain("ABCD-1234");
  });
});
