import {
  BookOpen,
  Coffee,
  Dumbbell,
  Gamepad2,
  MapPin,
  Moon,
  Trees,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { PlaceCategory } from "@/lib/types";
import { CATEGORY_BY_VALUE } from "@/lib/places";
import { readableOn } from "@/lib/colors";
import { MEDAL_COLORS, type Medal } from "@/lib/places-rank";

const REACT_ICONS: Record<string, LucideIcon> = {
  Utensils,
  Coffee,
  BookOpen,
  Trees,
  Dumbbell,
  Gamepad2,
  Moon,
  MapPin,
};

export function CategoryIcon({
  category,
  className,
}: {
  category: PlaceCategory;
  className?: string;
}) {
  const Icon = REACT_ICONS[CATEGORY_BY_VALUE[category].icon] ?? MapPin;
  return <Icon className={className} aria-hidden />;
}

// Raw lucide path data (24x24) so Leaflet divIcons can embed icons without
// rendering React into the map pane.
const SVG_PATHS: Record<string, string> = {
  Utensils:
    '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  Coffee:
    '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>',
  BookOpen:
    '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  Trees:
    '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>',
  Dumbbell:
    '<path d="M14.4 14.4 9.6 9.6"/><path d="M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z"/><path d="m21.5 21.5-1.4-1.4"/><path d="M3.9 3.9 2.5 2.5"/><path d="M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z"/>',
  Gamepad2:
    '<line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>',
  Moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  MapPin:
    '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
};

const RING = "border:2px solid #fff;box-shadow:0 2px 8px rgba(30,42,38,.25)";

const esc = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const STAR_POINTS = "12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2";

/** A dark ink star, drawn the same size everywhere (12 px). */
export function starSvg(size = 12, fill = "#1E2A26", stroke = "#1E2A26"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><polygon points="${STAR_POINTS}"/></svg>`;
}

/** The medal badge on a marker's top-right: a 22 px circle, 2 px white ring, dark ink star. */
export function medalBadgeHtml(medal: Medal): string {
  return `<div data-medal="${medal}" style="position:absolute;top:-8px;right:-8px;width:22px;height:22px;border-radius:9999px;background:${MEDAL_COLORS[medal]};border:2px solid #fff;box-sizing:border-box;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(30,42,38,.25)">${starSvg()}</div>`;
}

/**
 * HTML for a round category marker with a 2px white ring and a name pill beneath. A place in the top nine gets
 * a gold, silver or bronze star on its top-right (the selected marker keeps it).
 */
export function placeMarkerHtml(category: PlaceCategory, selected: boolean, name?: string, medal?: Medal | null): string {
  const c = CATEGORY_BY_VALUE[category];
  const fill = selected ? "#C2552D" : c.color;
  const stroke = readableOn(fill);
  const size = selected ? 44 : 36;
  const label = name
    ? `<div style="position:absolute;top:${size + 4}px;left:50%;transform:translateX(-50%);white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis;font:600 12px var(--font-figtree),system-ui,sans-serif;color:#1E2A26;background:rgba(251,247,239,.92);padding:2px 8px;border-radius:9999px">${esc(name)}</div>`
    : "";
  return `<div style="position:relative;width:${size}px;height:${size}px">
    <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${fill};${RING};display:flex;align-items:center;justify-content:center;transition:all .15s ease-out;box-sizing:border-box">
      <svg xmlns="http://www.w3.org/2000/svg" width="${selected ? 22 : 18}" height="${selected ? 22 : 18}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${SVG_PATHS[c.icon] ?? SVG_PATHS.MapPin}</svg>
    </div>${medal ? medalBadgeHtml(medal) : ""}${label}
  </div>`;
}

/**
 * HTML for a member's home pin: a 34 px circle with a white ring and shadow. With a photo it is filled with
 * the photo (object-fit: cover, alt = their name); without one it is their coloured initial. Leaflet icons
 * are plain HTML, so a photo that fails to load is handled by the map (see photos.ts), not by onerror.
 */
export function homeMarkerHtml(name: string, color: string, photoUrl?: string | null): string {
  if (photoUrl) {
    return `<div style="width:34px;height:34px;border-radius:9999px;background:${esc(color)};${RING};overflow:hidden;box-sizing:border-box"><img src="${esc(photoUrl)}" alt="${esc(name)}" draggable="false" style="display:block;width:100%;height:100%;object-fit:cover"></div>`;
  }
  const initial = (name.trim().charAt(0) || "?")
    .toUpperCase()
    .replace(/[<>&"']/g, "");
  return `<div style="width:34px;height:34px;border-radius:9999px;background:${color};color:${readableOn(color)};${RING};display:flex;align-items:center;justify-content:center;font:600 15px var(--font-figtree),system-ui,sans-serif">${initial}</div>`;
}
