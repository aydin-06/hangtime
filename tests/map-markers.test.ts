import { describe, expect, it } from "vitest";
import { homeMarkerHtml, medalBadgeHtml, placeMarkerHtml } from "@/components/map/icons";

describe("homeMarkerHtml", () => {
  it("draws the coloured initial when there is no photo", () => {
    const html = homeMarkerHtml("Aydin", "#C2552D");
    expect(html).toContain(">A<");
    expect(html).not.toContain("<img");
    expect(html).toContain("width:34px;height:34px");
  });
  it("fills a 34 px circle with the photo (cover, alt = name) when there is one", () => {
    const html = homeMarkerHtml("Aydin", "#C2552D", "https://x.supabase.co/storage/v1/object/sign/media/a.jpg?token=abc");
    expect(html).toContain('<img src="https://x.supabase.co/storage/v1/object/sign/media/a.jpg?token=abc"');
    expect(html).toContain('alt="Aydin"');
    expect(html).toContain("object-fit:cover");
    expect(html).toContain("width:34px;height:34px");
    expect(html).toContain("border:2px solid #fff"); // the same white ring as the initial
    expect(html).not.toContain(">A<");
  });
  it("keeps the same size with or without a photo", () => {
    for (const html of [homeMarkerHtml("Jo", "#6C8F3C"), homeMarkerHtml("Jo", "#6C8F3C", "https://x/y.jpg")]) expect(html).toContain("width:34px;height:34px");
  });
  it("escapes a name or link that tries to break out of the HTML", () => {
    const html = homeMarkerHtml('Mal"><script>x</script>', "#000", 'https://x/y.jpg" onerror="alert(1)');
    expect(html).not.toContain("<script>");
    expect(html).not.toMatch(/"\s*onerror=/);
    expect(html).toContain("&quot;");
  });
  it("falls back to ? for an empty name", () => {
    expect(homeMarkerHtml("  ", "#000")).toContain(">?<");
  });
});

describe("placeMarkerHtml medals", () => {
  it("draws no star without a medal", () => {
    expect(placeMarkerHtml("food", false, "Coho")).not.toContain("data-medal");
    expect(placeMarkerHtml("food", false, "Coho", null)).not.toContain("data-medal");
  });
  it("draws a 22 px badge in the medal colour with a 12 px star, for each medal", () => {
    const colors = { gold: "#F2B84B", silver: "#C9CED3", bronze: "#CD8A52" } as const;
    for (const m of ["gold", "silver", "bronze"] as const) {
      const html = placeMarkerHtml("coffee", false, "Blue Bottle", m);
      expect(html).toContain(`data-medal="${m}"`);
      expect(html).toContain(`background:${colors[m]}`);
      expect(html).toContain("width:22px;height:22px");
      expect(html).toContain("border:2px solid #fff");
      expect(html).toContain('width="12" height="12"');
    }
  });
  it("keeps the star on the selected marker and leaves marker sizes alone", () => {
    const html = placeMarkerHtml("study", true, "Green Library", "silver");
    expect(html).toContain('data-medal="silver"');
    expect(html).toContain("width:44px;height:44px");
    expect(placeMarkerHtml("study", false, "Green Library", "silver")).toContain("width:36px;height:36px");
  });
  it("is the same badge on its own", () => {
    expect(medalBadgeHtml("gold")).toContain('data-medal="gold"');
  });
});
