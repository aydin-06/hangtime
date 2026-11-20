import { Reactions, type ReactionMember } from "@/components/posts/Reactions";
import { DateTag, FilmStrip, FramedPhoto, HandTitle, IndexCard, StickyNote, Tape, TripChip, TurnoutStamp } from "@/components/scrapbook/pieces";
import { heightRatioFor, layoutCluster, likelyCut, ratioOf } from "@/lib/scrapbook/cluster";
import { entryTag } from "@/lib/scrapbook";
import type { ScrapbookEntry } from "@/lib/scrapbook-data";
import { cn } from "@/lib/utils";

/**
 * One adventure as a collage cluster (design 1b): a framed lead photo with the date tag taped on, extra photos as
 * an overlapping frame or a film strip, a turnout stamp, and the story as an index card, sticky note or handwritten
 * title. Stacks under the previous post and never overlaps it. Server-safe: no state; the hover lift is CSS.
 */
export function PostCluster({
  entry: e,
  index,
  memberCount,
  signedBy,
  members,
  meId,
}: {
  entry: ScrapbookEntry;
  index: number;
  memberCount: number;
  signedBy: string | null; // the poster's first name, for the signature
  members: ReactionMember[];
  meId: string;
}) {
  const body = e.body.trim();
  const L = layoutCluster({
    id: e.id,
    index,
    media: e.media.map((m) => ({ kind: m.kind, ratio: ratioOf(m.width, m.height) })),
    descriptionLength: body.length,
    peopleCount: e.people.length,
    memberCount,
  });
  const href = `/posts/${e.id}`;
  const titleId = `sb-${e.id}`;
  const eager = index < 2; // the first two clusters load at once; the rest wait until they are near
  const tag = entryTag(e.happenedOn, e.location);
  const [lead, ...rest] = e.media;
  const right = L.leadSide === "right";
  const there = Math.min(e.people.length, memberCount);

  const story =
    L.story === "card" ? (
      <IndexCard href={href} title={e.title} titleId={titleId} body={body} name={signedBy} cut={likelyCut(body)} deg={L.storyTilt} className="mx-3 md:mx-0">
        {!lead && <DateTag text={tag} deg={L.tagTilt} className="-top-3 left-2" />}
      </IndexCard>
    ) : L.story === "note" ? (
      <StickyNote href={href} title={e.title} titleId={titleId} body={body} name={signedBy} deg={L.storyTilt} className={cn("mt-1", right ? "ml-3 md:ml-0" : "ml-auto mr-3 md:mr-0")}>
        {!lead && <DateTag text={tag} deg={L.tagTilt} className="-top-3 left-2" />}
      </StickyNote>
    ) : (
      <div className="relative px-1 pt-5">
        {!lead && <DateTag text={tag} deg={L.tagTilt} className="top-0 left-1" />}
        <HandTitle href={href} title={e.title} titleId={titleId} />
      </div>
    );

  const reactions = <Reactions postId={e.id} initial={e.reactions} members={members} meId={meId} className="mx-1 mt-3" />;

  // No photos: the story leads, with the date tag on it.
  if (!lead) {
    return (
      <article aria-labelledby={titleId} className="relative pt-3" style={{ transform: `translateX(${L.nudgeX}px)` }}>
        {story}
        {reactions}
        {e.trip && <TripChip slug={e.trip.slug} name={e.trip.name} deg={L.tagTilt} className={cn("mt-3", L.story === "note" && "ml-1")} />}
        {L.stamp && <span className="sr-only">{there} of {memberCount} were there.</span>}
      </article>
    );
  }

  const photos = (
    <div className={cn("relative pb-3", e.trip && "pb-6")}>
      <div className={cn("relative flex items-start", right && "flex-row-reverse")}>
        <FramedPhoto href={href} item={lead} alt={e.title} eager={eager} ratio={L.leadHeightRatio} deg={L.leadTilt} className="w-[60%] shrink-0 md:w-[62%]">
          <DateTag text={tag} deg={L.tagTilt} className="-top-3 left-2" />
          <Tape className={cn("-top-3.5 h-5 w-16", right ? "left-[55%]" : "right-6")} deg={right ? -6 : 6} style={{ background: "rgba(242,184,75,.5)" }} />
        </FramedPhoto>

        {L.extras === "overlap" && rest[0] && (
          <FramedPhoto
            href={href}
            item={rest[0]}
            alt={e.title}
            eager={false}
            ratio={heightRatioFor(ratioOf(rest[0].width, rest[0].height))}
            deg={-L.leadTilt * 0.8 + (L.leadTilt >= 0 ? -3 : 3)}
            className={cn("mt-10 w-[40%] shrink-0 md:w-[44%]", right ? "-mr-6" : "-ml-6")}
          >
            {L.moreCount > 0 && (
              <span aria-hidden className="absolute bottom-3 right-3 rounded-full bg-ink/80 px-2 py-0.5 text-xs font-bold text-white">
                +{L.moreCount}
              </span>
            )}
          </FramedPhoto>
        )}
      </div>

      {L.extras === "filmstrip" && (
        <FilmStrip
          href={href}
          items={rest.slice(0, L.extraCount)}
          more={L.moreCount}
          label={`More photos from ${e.title}`}
          deg={-5}
          className={cn("relative z-10 -mt-5", right ? "mr-1" : "ml-auto")}
        />
      )}

      {L.stamp && (
        <>
          {/* Bottom corner of the photos, or the top corner when a film strip fills the bottom. */}
          <TurnoutStamp
            there={there}
            total={memberCount}
            className={L.extras === "filmstrip" ? "top-16" : "-bottom-1"}
            style={right ? { left: "calc(40% - 36px)" } : { right: "calc(40% - 36px)" }}
          />
          <span className="sr-only">{there} of {memberCount} were there.</span>
        </>
      )}

      {e.trip && <TripChip slug={e.trip.slug} name={e.trip.name} deg={L.tagTilt} className={cn("absolute -bottom-1", right ? "right-2" : "left-2")} />}
    </div>
  );

  return (
    <article aria-labelledby={titleId} className="relative pt-3 md:grid md:grid-cols-[56fr_44fr] md:items-center md:gap-6" style={{ transform: `translateX(${L.nudgeX}px)` }}>
      <div className={cn(right && "md:order-2")}>{photos}</div>
      <div className={cn("mt-2 md:mt-0", right && "md:order-1")}>
        {story}
        {reactions}
      </div>
    </article>
  );
}
