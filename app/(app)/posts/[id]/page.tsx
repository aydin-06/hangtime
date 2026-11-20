import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, EyeOff } from "lucide-react";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { PostActions } from "@/components/posts/PostActions";
import { PostGallery } from "@/components/posts/PostGallery";
import { Reactions } from "@/components/posts/Reactions";
import { getReactions } from "@/lib/reactions-data";
import { requireMember } from "@/lib/auth";
import { getMembers, getPost } from "@/lib/data";
import { publicEnv } from "@/lib/env";
import { signPaths } from "@/lib/signed-media";
import { fmtDateKey } from "@/lib/time";

// Page metadata is public even though the page content is not, so it stays generic.
export function generateMetadata(): Metadata {
  return { title: `A post on ${publicEnv.appName}`, description: "Open the link to see the post." };
}

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { userId, profile } = await requireMember(`/posts/${id}`);
  const post = await getPost(id);
  if (!post) notFound();

  const [members, reactions] = await Promise.all([getMembers(), getReactions([post.id])]);
  const signed = await signPaths(post.media.flatMap((m) => [m.storage_path, m.thumb_path]));
  const author = members.find((m) => m.id === post.created_by);
  const there = members.filter((m) => post.people.includes(m.id));
  const canEdit = post.created_by === userId || profile.is_admin;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Back to the wall
      </Link>

      <PostGallery
        title={post.title}
        items={post.media.map((m) => ({
          id: m.id,
          kind: m.kind,
          url: signed[m.storage_path] ?? null,
          thumbUrl: m.thumb_path ? (signed[m.thumb_path] ?? null) : null,
        }))}
      />

      <header className="space-y-1.5">
        {post.hidden && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-sand px-3 py-1 text-xs font-semibold">
            <EyeOff className="size-3.5" aria-hidden /> Hidden from the wall
          </p>
        )}
        <h1 className="page-title">{post.title}</h1>
        <p className="text-sm text-muted-foreground">
          {fmtDateKey(post.happened_on, "EEEE, MMMM d, yyyy")}
          {post.location_text && ` · ${post.location_text}`}
          {author && ` · posted by ${author.display_name}`}
        </p>
      </header>

      {there.length > 0 && (
        <section aria-label="Who was there" className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-muted-foreground">Who was there</span>
          <ul className="flex flex-wrap gap-1.5">
            {there.map((m) => (
              <li key={m.id}>
                <MemberAvatar name={m.display_name} color={m.color} size={32} src={m.avatarUrl} />
                <span className="sr-only">{m.display_name}</span>
              </li>
            ))}
          </ul>
          <span className="text-sm text-muted-foreground">{there.map((m) => m.display_name).join(", ")}</span>
        </section>
      )}

      {post.body && <p className="whitespace-pre-wrap text-[1.0625rem] leading-relaxed">{post.body}</p>}

      <Reactions postId={post.id} initial={reactions.get(post.id)!} members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))} meId={userId} />

      {post.plan_id && (
        <Link href={`/plans/${post.plan_id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-cypress underline-offset-4 hover:underline">
          See the plan this came from
        </Link>
      )}

      <PostActions postId={post.id} title={post.title} canEdit={canEdit} isAdmin={profile.is_admin} hidden={post.hidden} />
    </div>
  );
}
