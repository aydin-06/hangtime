// Layout for one Scrapbook post (design 1b): every random-looking choice comes from a hash of the post id, so a
// post looks the same on every visit and on every page. Pure: no React, no DOM, no Math.random.

export type ClusterInput = {
  id: string; // post id, the seed for every random-looking choice
  index: number; // position in the feed, for left/right alternation
  media: { kind: "image" | "video"; ratio: number }[]; // width / height
  descriptionLength: number;
  peopleCount: number;
  memberCount: number;
};

export type ClusterLayout = {
  leadSide: "left" | "right" | null; // null when there is no media
  leadTilt: number; // -4..4 degrees
  leadHeightRatio: number; // height / width of the lead frame, clamped 0.75..1.4
  extras: "none" | "overlap" | "filmstrip";
  extraCount: number; // shown thumbnails, max 3
  moreCount: number; // the "+N" figure
  story: "card" | "note" | "title";
  storyTilt: number; // -1.5..1.5 for a card, about -2 for a note
  tagTilt: number; // about 3
  stamp: boolean; // peopleCount / memberCount >= 0.8
  nudgeX: number; // small horizontal offset, -12..12 px
};

export const CARD_MIN_CHARS = 140;
export const STAMP_SHARE = 0.8;
export const MIN_HEIGHT_RATIO = 0.75;
export const MAX_HEIGHT_RATIO = 1.4;
export const FALLBACK_RATIO = 4 / 3; // width / height when a photo has no recorded size
export const FILMSTRIP_MAX = 3;

/** FNV-1a, 32 bit. */
function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A repeatable number in [0, 1) for this post and this purpose. */
const unit = (id: string, salt: string) => fnv1a(`${id}:${salt}`) / 0x1_0000_0000;
const between = (id: string, salt: string, lo: number, hi: number) => Math.round((lo + unit(id, salt) * (hi - lo)) * 10) / 10;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Height as a fraction of width for a photo whose width / height is `ratio`, kept between 0.75 and 1.4. */
export function heightRatioFor(ratio: number): number {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : FALLBACK_RATIO;
  return clamp(1 / r, MIN_HEIGHT_RATIO, MAX_HEIGHT_RATIO);
}

/** width / height from a stored size; 4:3 when it is missing. */
export function ratioOf(width: number | null, height: number | null): number {
  return width && height && width > 0 && height > 0 ? width / height : FALLBACK_RATIO;
}

export function layoutCluster(input: ClusterInput): ClusterLayout {
  const { id, index, media, descriptionLength, peopleCount, memberCount } = input;
  const hasMedia = media.length > 0;
  const more = Math.max(0, media.length - 1); // items beyond the lead

  const extras: ClusterLayout["extras"] = more === 0 ? "none" : more <= 2 ? "overlap" : "filmstrip";
  // One framed extra for one or two more items (a "+1" shows on it for the second); up to three thumbnails on a strip.
  const extraCount = extras === "none" ? 0 : extras === "overlap" ? 1 : Math.min(FILMSTRIP_MAX, more);
  const moreCount = extras === "none" ? 0 : more - extraCount;

  const story: ClusterLayout["story"] = descriptionLength >= CARD_MIN_CHARS ? "card" : descriptionLength > 0 ? "note" : "title";

  return {
    leadSide: hasMedia ? (index % 2 === 0 ? "left" : "right") : null,
    leadTilt: between(id, "lead", -4, 4),
    leadHeightRatio: hasMedia ? heightRatioFor(media[0].ratio) : 1,
    extras,
    extraCount,
    moreCount,
    story,
    storyTilt: story === "card" ? between(id, "story", -1.5, 1.5) : story === "note" ? between(id, "story", -2.3, -1.7) : 0,
    tagTilt: between(id, "tag", 2, 4),
    stamp: memberCount > 0 && peopleCount / memberCount >= STAMP_SHARE,
    nudgeX: Math.round(between(id, "nudge", -12, 12)),
  };
}

/** Roughly how many 14 px lines the story takes in the card: used to decide whether "Keep reading" is needed. */
export function estimatedLines(body: string, charsPerLine = 38): number {
  return body.split("\n").reduce((n, para) => n + Math.max(1, Math.ceil(para.length / charsPerLine)), 0);
}

/** Whether a story is probably longer than the card's 8 lines. */
export const likelyCut = (body: string, maxLines = 8) => estimatedLines(body) > maxLines;
