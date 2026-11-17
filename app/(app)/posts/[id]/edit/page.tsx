import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PostForm } from "@/components/posts/PostForm";
import { requireMember } from "@/lib/auth";
import { getMembers, getPlaces, getPost, getTrips } from "@/lib/data";
import { tripsForPicker } from "@/lib/trips";
import { signPaths } from "@/lib/signed-media";
import { todayKey } from "@/lib/time";

// Claude calls can take a while
export const maxDuration = 60;

export const metadata: Metadata = { title: "Edit post" };

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { userId, profile } = await requireMember(`/posts/${id}/edit`);
  const post = await getPost(id);
  if (!post) notFound();
  if (post.created_by !== userId && !profile.is_admin) redirect(`/posts/${id}`);

  const [members, places, allTrips] = await Promise.all([getMembers(), getPlaces(), getTrips()]);
  const signed = await signPaths(post.media.map((m) => m.thumb_path ?? (m.kind === "image" ? m.storage_path : null)));

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="page-title">Edit post</h1>
      <PostForm
        mode="edit"
        postId={post.id}
        initial={{
          title: post.title,
          body: post.body,
          happenedOn: post.happened_on,
          locationText: post.location_text ?? "",
          placeId: post.place_id,
          planId: post.plan_id,
          tripId: post.trip_id,
          people: post.people,
        }}
        places={places.map((p) => ({ id: p.id, name: p.name }))}
        members={members.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))}
        existingMedia={post.media.map((m) => ({
          id: m.id,
          kind: m.kind,
          thumbUrl: signed[m.thumb_path ?? m.storage_path] ?? null,
        }))}
        today={todayKey()}
        trips={tripsForPicker(allTrips).map((t) => ({ id: t.id, name: t.name }))}
      />
    </div>
  );
}
