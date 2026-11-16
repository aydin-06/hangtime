// Collage layout. Pure: pieces and a container width in, positions out, so it works at any width
// and is easy to test. Spec: Hangtime Phase 2 Build Plan, section 6.

export type PieceKind = "photo" | "video" | "note" | "caption";
export type PieceSize = "s" | "m" | "l";

export type LayoutInput = {
  id: string;
  kind: PieceKind;
  size: PieceSize;
  tilt: number; // degrees, -6..6
  text?: string | null; // note and caption
  aspect?: number | null; // width / height of the photo or video
  tagged?: boolean; // first piece of a post: text pieces reserve room for the date tag
};

export type LayoutItem = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotate: number;
  z: number;
  tape: boolean;
  column: number;
};

export type WallLayout = { items: LayoutItem[]; height: number; columns: number };

export const GUTTER = 12;
export const OVERLAP = 16;
export const FRAME = 8; // white border on photos and videos
export const MAX_NUDGE = 8;
export const TAG_ROOM = 26;
/** How far a photo's date tag sticks out above the frame. Text above must clear OVERLAP + this. */
export const TAG_PROTRUDE = 10;

// Text metrics. The renderer uses the same numbers, so estimated height matches what is drawn.
export const NOTE = { font: 15, line: 21, charW: 7.8, padX: 14, padY: 30 } as const; // padY clears the 16 px overlap plus a 10 px tag
export const CAPTION = { font: 27, line: 30, charW: 12.4, padX: 6, padY: 28 } as const;

export function columnCount(containerWidth: number): number {
  if (containerWidth >= 1024) return 4;
  if (containerWidth >= 640) return 3;
  return 2;
}

/** FNV-1a. Stable across renders and platforms, which is all the nudge and tape need. */
export function hashId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Horizontal nudge between -8 and 8 px, from the piece id. */
export function nudgeFor(id: string): number {
  return (hashId(id) % (MAX_NUDGE * 2 + 1)) - MAX_NUDGE;
}

/** Every third photo gets tape. Chosen by the same hash, so it never flickers between renders. */
export function hasTape(id: string, kind: PieceKind): boolean {
  return kind === "photo" && hashId(`tape:${id}`) % 3 === 0;
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

/** Estimated rendered height of a text piece at a given width. */
export function textHeight(kind: "note" | "caption", text: string, width: number, tagged = false): number {
  const m = kind === "note" ? NOTE : CAPTION;
  const perLine = Math.max(4, Math.floor((width - m.padX * 2) / m.charW));
  // Word wrap, not just character count: long words push whole words to the next line.
  let lines = 1;
  let used = 0;
  for (const word of (text || " ").split(/\s+/)) {
    const w = word.length;
    if (used === 0) used = w;
    else if (used + 1 + w <= perLine) used += 1 + w;
    else {
      lines++;
      used = w;
    }
    if (w > perLine) {
      const extra = Math.ceil(w / perLine) - 1;
      lines += extra;
      used = w - extra * perLine;
    }
  }
  return lines * m.line + m.padY * 2 + (tagged ? TAG_ROOM : 0);
}

function pieceHeight(p: LayoutInput, width: number): number {
  if (p.kind === "note" || p.kind === "caption") {
    return textHeight(p.kind, p.text ?? "", width, p.tagged);
  }
  const aspect = clamp(p.aspect && p.aspect > 0 ? p.aspect : 4 / 3, 0.6, 1.8);
  return Math.round((width - FRAME * 2) / aspect) + FRAME * 2;
}

export function layoutWall(pieces: LayoutInput[], containerWidth: number): WallLayout {
  const columns = columnCount(containerWidth);
  const colW = (containerWidth - GUTTER * (columns - 1)) / columns;
  const bottoms: number[] = Array(columns).fill(0); // where each column's content ends
  const stacked: number[] = Array(columns).fill(0); // how many pieces each column holds
  const items: LayoutItem[] = [];

  for (const p of pieces) {
    const span = p.size === "l" ? Math.min(2, columns) : 1;
    const width = span === 2 ? colW * 2 + GUTTER : p.size === "s" ? colW * 0.7 : colW;

    // The column (or pair of columns for `l`) whose content ends highest. Ties go left.
    let col = 0;
    let best = Infinity;
    for (let c = 0; c <= columns - span; c++) {
      const bottom = span === 2 ? Math.max(bottoms[c], bottoms[c + 1]) : bottoms[c];
      if (bottom < best) {
        best = bottom;
        col = c;
      }
    }

    const height = pieceHeight(p, width);
    const first = best === 0;
    const y = first ? 0 : best - OVERLAP;
    const slot = col * (colW + GUTTER);
    const baseX = slot + (span === 1 ? (colW - width) / 2 : 0);
    const x = clamp(baseX + nudgeFor(p.id), 0, Math.max(0, containerWidth - width));

    const depth = span === 2 ? Math.max(stacked[col], stacked[col + 1]) : stacked[col];
    items.push({
      id: p.id,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      width: Math.round(width * 10) / 10,
      height,
      rotate: clamp(Math.round(p.tilt), -6, 6),
      // Alternate which neighbour is on top, except a tagged piece always sits above the piece
      // before it, so its date tag can never be covered.
      z: p.tagged ? 3 : depth % 2 === 0 ? 1 : 2,
      tape: hasTape(p.id, p.kind),
      column: col,
    });

    for (let c = col; c < col + span; c++) {
      bottoms[c] = y + height;
      stacked[c] = depth + 1;
    }
  }

  return { items, height: Math.ceil(Math.max(0, ...bottoms)) + OVERLAP, columns };
}
