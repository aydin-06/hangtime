"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setTripCover } from "@/lib/actions/trip-cover";
import { IMAGE_ACCEPT, decodeImage, isImageType, toJpeg } from "@/lib/browser-image";
import { createClient } from "@/lib/supabase/client";
import { COVER_QUALITY, COVER_THUMB_WIDTH, COVER_WIDTH, coverPath, coverThumbPath, scaledHeight } from "@/lib/trip-summary";

/** Trip planners: "Change cover" (or "Add cover") and "Remove cover" on a trip's header. */
export function TripCoverControls({ tripId, hasCover }: { tripId: string; hasCover: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!isImageType(file.type)) return void toast.error("Use a JPEG, PNG or WebP photo.");

    setUploading(true);
    const supabase = createClient();
    const uploaded: string[] = [];
    try {
      // 1,200 px wide (never enlarged) at 85% quality, plus a 200 px thumbnail
      const img = await decodeImage(file);
      let full: Blob, thumb: Blob;
      try {
        const w = Math.min(COVER_WIDTH, img.w);
        const tw = Math.min(COVER_THUMB_WIDTH, img.w);
        const region = { sx: 0, sy: 0, sw: img.w, sh: img.h };
        full = await toJpeg(img, region, w, scaledHeight(img.w, img.h, w), COVER_QUALITY);
        thumb = await toJpeg(img, region, tw, scaledHeight(img.w, img.h, tw), COVER_QUALITY);
      } finally {
        img.close();
      }

      const path = coverPath(tripId, crypto.randomUUID());
      for (const [p, blob] of [[path, full], [coverThumbPath(path), thumb]] as const) {
        const up = await supabase.storage.from("media").upload(p, blob, { contentType: "image/jpeg", upsert: false });
        if (up.error) throw new Error("Couldn't upload that photo. Try again.");
        uploaded.push(p);
      }

      const res = await setTripCover(tripId, path);
      if (!res.ok) throw new Error(res.error);
      uploaded.length = 0; // saved: nothing to clean up
      toast.success("Cover updated");
      router.refresh();
    } catch (err) {
      if (uploaded.length > 0) await supabase.storage.from("media").remove(uploaded); // don't leave orphans behind
      toast.error(err instanceof Error ? err.message : "Couldn't update the cover.");
    } finally {
      setUploading(false);
    }
  }

  function remove() {
    startTransition(async () => {
      const res = await setTripCover(tripId, null);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Cover removed");
      router.refresh();
    });
  }

  return (
    <>
      <input ref={input} type="file" accept={IMAGE_ACCEPT} className="sr-only" aria-label="Choose a cover photo" tabIndex={-1} onChange={onPick} />
      <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={uploading || pending}>
        <Camera /> {uploading ? "Uploading…" : hasCover ? "Change cover" : "Add cover"}
      </Button>
      {hasCover && (
        <Button type="button" variant="ghost" className="text-danger" onClick={remove} disabled={uploading || pending}>
          <Trash2 /> Remove cover
        </Button>
      )}
    </>
  );
}
