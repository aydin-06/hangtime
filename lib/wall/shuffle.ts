// The editor's Shuffle: the fallback when Claude is unavailable. Pure, so it can be tested.

export type ShuffleInput = {
  id: string;
  pinned: boolean;
  tilt: number;
  happenedOn: string; // yyyy-MM-dd of the post
  kind: "photo" | "video" | "note" | "caption";
};

export type ShuffleResult = { id: string; tilt: number }[];

const KIND_RANK: Record<ShuffleInput["kind"], number> = { photo: 0, video: 0, caption: 1, note: 2 };

/** A tilt from -6 to 6 that differs from `avoid` (the neighbour's) and from `current`. */
export function rollTilt(rng: () => number, avoid: number[]): number {
  for (let i = 0; i < 20; i++) {
    const t = Math.floor(rng() * 13) - 6;
    if (!avoid.includes(t)) return t;
  }
  return 0;
}

/**
 * Reorders the unpinned pieces newest post first and re-rolls their tilts. Pinned pieces keep
 * the exact positions they have now. Pieces of one post stay together, photos before text.
 * Returns the full new order with tilts (pinned pieces keep their own tilt).
 */
export function shuffleWall(pieces: ShuffleInput[], rng: () => number = Math.random): ShuffleResult {
  const free = pieces
    .filter((p) => !p.pinned)
    .map((p, i) => ({ p, i }))
    .sort(
      (a, b) =>
        b.p.happenedOn.localeCompare(a.p.happenedOn) ||
        KIND_RANK[a.p.kind] - KIND_RANK[b.p.kind] ||
        a.i - b.i,
    )
    .map((x) => x.p);

  const out: ShuffleResult = [];
  let next = 0;
  for (const p of pieces) {
    if (p.pinned) {
      out.push({ id: p.id, tilt: p.tilt });
      continue;
    }
    const placed = free[next++];
    const prev = out.length > 0 ? out[out.length - 1].tilt : null;
    out.push({ id: placed.id, tilt: rollTilt(rng, prev === null ? [] : [prev]) });
  }
  return out;
}
