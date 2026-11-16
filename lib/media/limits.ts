// Media rules from the Phase 2 plan. Pure, so they can be tested and shared by the form and the server.

export const LIMITS = {
  maxItems: 10,
  maxVideos: 2,
  maxVideoBytes: 50 * 1024 * 1024,
  maxVideoSeconds: 60,
  maxPhotoEdge: 2000,
  thumbEdge: 600,
  posterEdge: 800,
  photoQuality: 0.85,
  thumbQuality: 0.8,
  // The free plan has 1 GB. Uploads are refused above 900 MB.
  storageCapBytes: 900 * 1024 * 1024,
  storageTotalBytes: 1000 * 1024 * 1024,
} as const;

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;
/** The file input's `accept`, exactly these types, so phones offer compatible formats. */
export const ACCEPT = [...PHOTO_TYPES, ...VIDEO_TYPES].join(",");

export type MediaKind = "image" | "video";

export function kindOf(mime: string): MediaKind | null {
  if ((PHOTO_TYPES as readonly string[]).includes(mime)) return "image";
  if ((VIDEO_TYPES as readonly string[]).includes(mime)) return "video";
  return null;
}

/** Scale (w, h) down so the long edge is at most `max`. Never scales up. */
export function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  const long = Math.max(w, h);
  if (long <= max) return { width: w, height: h };
  const f = max / long;
  return { width: Math.max(1, Math.round(w * f)), height: Math.max(1, Math.round(h * f)) };
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s} seconds`;
}

/** Message to show before uploading a video, or null if it is within the limits. */
export function checkVideo(bytes: number, durationS: number): string | null {
  if (bytes > LIMITS.maxVideoBytes) {
    return `This video is ${formatBytes(bytes)}. The limit is ${formatBytes(LIMITS.maxVideoBytes)}.`;
  }
  if (durationS > LIMITS.maxVideoSeconds + 0.5) {
    return `This video is ${formatDuration(durationS)} long. The limit is ${LIMITS.maxVideoSeconds} seconds.`;
  }
  return null;
}

/** Can another item of this kind be added to a post that already has these? */
export function checkCounts(current: { videos: number; total: number }, add: MediaKind): string | null {
  if (current.total >= LIMITS.maxItems) return `A post can have up to ${LIMITS.maxItems} photos and videos.`;
  if (add === "video" && current.videos >= LIMITS.maxVideos) return `A post can have up to ${LIMITS.maxVideos} videos.`;
  return null;
}

export function extFor(mime: string): string {
  if (mime === "video/mp4") return "mp4";
  if (mime === "video/quicktime") return "mov";
  if (mime === "video/webm") return "webm";
  return "jpg"; // photos are re-encoded as JPEG
}

/** `posts/{post}/{uuid}.{ext}` and `posts/{post}/{uuid}_thumb.jpg` */
export function mediaPath(postId: string, id: string, ext: string): string {
  return `posts/${postId}/${id}.${ext}`;
}
export function thumbPath(postId: string, id: string): string {
  return `posts/${postId}/${id}_thumb.jpg`;
}

/** A path is acceptable for a post only if it is directly inside that post's folder. */
export function pathBelongsToPost(path: string, postId: string): boolean {
  return new RegExp(`^posts/${postId}/[A-Za-z0-9_.-]+$`).test(path);
}

/** Message for an upload that would pass the storage cap, or null. */
export function checkStorage(usedBytes: number, addBytes: number): string | null {
  if (usedBytes + addBytes > LIMITS.storageCapBytes) {
    return "The group's photo and video storage is almost full, so new uploads are paused. Ask an admin to free up space.";
  }
  return null;
}
