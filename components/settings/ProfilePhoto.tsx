"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Trash2 } from "lucide-react";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { useAvatarUpload } from "@/components/settings/useAvatarUpload";
import { Button } from "@/components/ui/button";
import { removeAvatar } from "@/lib/actions/profile";
import { AVATAR_ACCEPT } from "@/lib/avatar";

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
  const [removed, setRemoved] = useState(false);
  const [busy, startTransition] = useTransition();
  const { preview, setPreview, pending, onPick } = useAvatarUpload(userId, () => setRemoved(false));

  const shown = removed ? null : (preview ?? avatarUrl);
  const hasPhoto = !!shown;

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
