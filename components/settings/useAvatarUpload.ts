"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { setAvatar } from "@/lib/actions/profile";
import { avatarPath, centeredSquare, AVATAR_PX, AVATAR_QUALITY, isAvatarType } from "@/lib/avatar";
import { decodeImage, toJpeg } from "@/lib/browser-image";
import { createClient } from "@/lib/supabase/client";

/** Crops to a centred square, resizes to 256 px and encodes as JPEG at 85%. */
async function toAvatarBlob(file: File): Promise<Blob> {
  const img = await decodeImage(file);
  try {
    const { sx, sy, size } = centeredSquare(img.w, img.h);
    return await toJpeg(img, { sx, sy, sw: size, sh: size }, AVATAR_PX, AVATAR_PX, AVATAR_QUALITY);
  } finally {
    img.close();
  }
}

/**
 * Picking, cropping, uploading and saving a profile photo, shared by Settings and the welcome steps. Give the
 * result's `onPick` to a file input's onChange. `preview` shows the new photo at once, before the page
 * refreshes; `pending` is true while it uploads; `onSaved` runs after the photo is saved.
 */
export function useAvatarUpload(userId: string, onSaved?: () => void) {
  const router = useRouter();
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!isAvatarType(file.type)) return void toast.error("Use a JPEG, PNG or WebP photo.");

    setPending(true);
    const supabase = createClient();
    let uploaded: string | null = null;
    try {
      const blob = await toAvatarBlob(file);
      const path = avatarPath(userId, crypto.randomUUID());
      const up = await supabase.storage.from("media").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (up.error) throw new Error("Couldn't upload that photo. Try again.");
      uploaded = path;

      const res = await setAvatar(path);
      if (!res.ok) throw new Error(res.error);
      uploaded = null; // saved: nothing to clean up
      setPreview(URL.createObjectURL(blob));
      onSaved?.();
      toast.success("Photo updated");
      router.refresh();
    } catch (err) {
      if (uploaded) await supabase.storage.from("media").remove([uploaded]); // don't leave an orphan behind
      toast.error(err instanceof Error ? err.message : "Couldn't update your photo.");
    } finally {
      setPending(false);
    }
  }

  return { preview, setPreview, pending, onPick };
}
