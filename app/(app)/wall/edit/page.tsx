import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { WallEditor } from "@/components/wall/WallEditor";
import { requireMember } from "@/lib/auth";
import { getEditorPieces, getPostChoices } from "@/lib/wall/editor-data";

// Claude calls can take a while
export const maxDuration = 60;

export const metadata: Metadata = { title: "Arrange the wall" };

export default async function WallEditPage() {
  const { profile } = await requireMember("/wall/edit");
  if (!profile.is_admin) redirect("/");

  const [pieces, posts] = await Promise.all([getEditorPieces(), getPostChoices()]);
  // A fresh key when the saved wall changes, so the editor picks up server changes after a refresh.
  const version = pieces.map((p) => `${p.id}:${p.size}:${p.tilt}:${p.pinned ? 1 : 0}:${p.text ?? ""}`).join("|");

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Back to Home
        </Link>
        <h1 className="page-title">Arrange the wall</h1>
        <p className="text-sm text-muted-foreground">
          Reorder, resize and tilt pieces. Pinned pieces stay where they are when the wall is shuffled.
        </p>
      </div>
      <WallEditor key={version} initialPieces={pieces} posts={posts} />
    </div>
  );
}
