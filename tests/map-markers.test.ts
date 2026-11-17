import { describe, expect, it } from "vitest";
import { homeMarkerHtml } from "@/components/map/icons";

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
