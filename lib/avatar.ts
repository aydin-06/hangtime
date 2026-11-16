// Profile photo rules. Pure, so the geometry and paths can be tested.

export const AVATAR_PX = 256;
export const AVATAR_QUALITY = 0.85;
export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** The file input's `accept`: exactly these three types. */
export const AVATAR_ACCEPT = AVATAR_TYPES.join(",");

export function isAvatarType(mime: string): boolean {
  return (AVATAR_TYPES as readonly string[]).includes(mime);
}

/** The largest centred square in a w x h image: where to start cutting and how big it is. */
export function centeredSquare(w: number, h: number): { sx: number; sy: number; size: number } {
  const size = Math.min(w, h);
  return { sx: Math.floor((w - size) / 2), sy: Math.floor((h - size) / 2), size };
}

/** `avatars/{user id}/{file id}.jpg` in the private media bucket. */
export function avatarPath(userId: string, fileId: string): string {
  return `avatars/${userId}/${fileId}.jpg`;
}

/** A path counts as someone's avatar only if it is directly inside their own folder. */
export function isAvatarPathOf(path: string, userId: string): boolean {
  return new RegExp(`^avatars/${userId}/[A-Za-z0-9_-]+\\.jpg$`).test(path);
}
