"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { EyeOff, Pencil, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { deletePost, setPostHidden } from "@/lib/actions/posts";

/** Edit and Delete for the author and admins; "Hide from wall" for admins only. */
export function PostActions({
  postId,
  title,
  canEdit,
  isAdmin,
  hidden,
}: {
  postId: string;
  title: string;
  canEdit: boolean;
  isAdmin: boolean;
  hidden: boolean;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [isHidden, setIsHidden] = useState(hidden);
  const [pending, startTransition] = useTransition();

  if (!canEdit && !isAdmin) return null;

  function remove() {
    startTransition(async () => {
      const res = await deletePost(postId);
      setConfirm(false);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Post deleted");
      router.push("/");
      router.refresh();
    });
  }

  function toggleHidden(next: boolean) {
    setIsHidden(next);
    startTransition(async () => {
      const res = await setPostHidden(postId, next);
      if (!res.ok) {
        setIsHidden(!next);
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4">
      <div className="flex flex-wrap gap-2">
        {canEdit && (
          <>
            <Button asChild variant="outline">
              <Link href={`/posts/${postId}/edit`}>
                <Pencil /> Edit
              </Link>
            </Button>
            <Button type="button" variant="outline" className="text-danger" onClick={() => setConfirm(true)} disabled={pending}>
              <Trash2 /> Delete
            </Button>
          </>
        )}
      </div>
      {isAdmin && (
        <div className="flex min-h-11 items-center justify-between gap-4 rounded-xl bg-sand px-4">
          <Label htmlFor="hide-post" className="flex items-center gap-2 font-semibold">
            <EyeOff className="size-4" aria-hidden /> Hide from wall
          </Label>
          <Switch id="hide-post" checked={isHidden} onCheckedChange={toggleHidden} disabled={pending} />
        </div>
      )}

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              The photos, video and text are removed for good, and it disappears from the wall.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove} disabled={pending}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
