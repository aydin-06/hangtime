"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Trash2 } from "lucide-react";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { Button } from "@/components/ui/button";
import { removeAvatar, setAvatar } from "@/lib/actions/profile";
import { AVATAR_ACCEPT, AVATAR_PX, AVATAR_QUALITY, avatarPath, centeredSquare, isAvatarType } from "@/lib/avatar";
import { createClient } from "@/lib/supabase/client";

/** Decodes the picked file with its camera rotation applied, so portrait photos aren't sideways. */
async function decode(file: File): Promise<{ source: CanvasImageSource; w: number; h: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall back to an <img> */
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("Couldn't read that image.");
  }
  return { source: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

/** Crops to a centred square, resizes to 256 px and encodes as JPEG at 85%. */
async function toAvatarBlob(file: File): Promise<Blob> {
  const img = await decode(file);
  try {
    const { sx, sy, size } = centeredSquare(img.w, img.h);
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_PX;
    canvas.height = AVATAR_PX;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser can't resize photos.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img.source, sx, sy, size, size, 0, 0, AVATAR_PX, AVATAR_PX);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", AVATAR_QUALITY));
    if (!blob) throw new Error("Couldn't process that photo.");
    return blob;
  } finally {
    img.close();
  }
}

/** Settings: "Profile photo", with the current avatar at 64 px, Upload or Change, and Remove. */
export function ProfilePhoto({
  userId,
  name,
  color,
  avatarUrl,
}: {
  userId: string;
  name: string;
  color: string;
  avatarUrl: string | null;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null); // shows the new photo at once, before the page refreshes
  const [removed, setRemoved] = useState(false);
  const [busy, startTransition] = useTransition();
  const [pending, setPending] = useState(false);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const shown = removed ? null : (preview ?? avatarUrl);
  const hasPhoto = !!shown;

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
      setRemoved(false);
      setPreview(URL.createObjectURL(blob));
      toast.success("Photo updated");
      router.refresh();
    } catch (err) {
      if (uploaded) await supabase.storage.from("media").remove([uploaded]); // don't leave an orphan behind
      toast.error(err instanceof Error ? err.message : "Couldn't update your photo.");
    } finally {
      setPending(false);
    }
  }

  function remove() {
    startTransition(async () => {
      const res = await removeAvatar();
      if (!res.ok) return void toast.error(res.error);
      setRemoved(true);
      setPreview(null);
      toast.success("Photo removed");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <MemberAvatar name={name} color={color} size={64} src={shown} />
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Profile photo</p>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept={AVATAR_ACCEPT} className="sr-only" aria-label="Choose a profile photo" onChange={onPick} tabIndex={-1} />
          <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={pending || busy}>
            <Camera /> {pending ? "Uploading…" : hasPhoto ? "Change" : "Upload photo"}
          </Button>
          {hasPhoto && (
            <Button type="button" variant="ghost" className="text-danger" onClick={remove} disabled={pending || busy}>
              <Trash2 /> Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">JPEG, PNG or WebP. It&apos;s cropped to a square.</p>
      </div>
    </div>
  );
}
