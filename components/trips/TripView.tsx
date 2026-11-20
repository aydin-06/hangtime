import Link from "next/link";
import { CalendarDays, ExternalLink, MapPin } from "lucide-react";
import { IdeasSection } from "@/components/trips/IdeasSection";
import { GoingControl } from "@/components/trips/GoingControl";
import { TravelSection } from "@/components/trips/TravelSection";
import { AddItemButton, ArchiveButton, EditItemButton, EditTripButton, PendingCard } from "@/components/trips/TripEdits";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { WaveMark } from "@/components/ui/WaveMark";
import type { TripDetail } from "@/lib/data";
import { describeChange, type ChangeView } from "@/lib/trip-diff";
import type { MemberWithAvatar, TripChangeRequest, TripItem } from "@/lib/types";
import { fmtDateKey } from "@/lib/time";
import { fmtLocal, fmtLocalTime, groupItinerary, hasClockTime, tzCaption } from "@/lib/trip-format";
import { countdownLabel, tripDays, tripRange, tripStatus } from "@/lib/trips";
import { buttonVariants } from "@/components/ui/button";

const safeUrl = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);

function Section({ id, title, caption, children }: { id: string; title: string; caption?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="space-y-0.5">
        <h2 id={id} className="section-label">
          {title} <WaveMark />
        </h2>
        {caption && <p className="text-xs text-muted-foreground">{caption}</p>}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4 text-sm text-muted-foreground">{children}</p>
);

function ItemLink({ url }: { url: string | null }) {
  const href = safeUrl(url);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 break-all text-sm font-semibold text-cypress underline-offset-4 hover:underline">
      <ExternalLink className="size-3.5 shrink-0" aria-hidden /> {href.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 60)}
    </a>
  );
}

function LodgingCard({ item, children }: { item: TripItem; children?: React.ReactNode }) {
  return (
    <li className="space-y-1.5 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4">
      <p className="font-semibold">{item.title}</p>
      {item.location && (
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {item.location}
        </p>
      )}
      {(item.starts_at || item.ends_at) && (
        <p className="flex items-start gap-1.5 text-sm">
          <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span>
            {item.starts_at && <>Check-in {fmtLocal(item.starts_at, "EEE MMM d")}{hasClockTime(item.starts_at) && `, ${fmtLocalTime(item.starts_at)}`}</>}
            {item.starts_at && item.ends_at && " · "}
            {item.ends_at && <>Check-out {fmtLocal(item.ends_at, "EEE MMM d")}{hasClockTime(item.ends_at) && `, ${fmtLocalTime(item.ends_at)}`}</>}
          </span>
        </p>
      )}
      {item.body && <p className="whitespace-pre-wrap text-sm leading-snug">{item.body}</p>}
      <ItemLink url={item.url} />
      {children}
    </li>
  );
}

/** Everything on a trip's page. Pure presentation: the route loads the data and passes it in. */
export function TripView({ detail, members, userId, planner, planning, costs, coverUrl, coverControls, now = new Date() }: { detail: TripDetail; members: MemberWithAvatar[]; userId: string; planner: boolean; planning?: React.ReactNode; costs?: React.ReactNode; coverUrl?: string | null; coverControls?: React.ReactNode; now?: Date }) {
  const { trip, items, optedOut, travel, ideas } = detail;
  const status = tripStatus(trip, now);
  const past = status === "past";
  const readOnly = past && !planner;

  const out = new Set(optedOut);
  const going = members.filter((m) => !out.has(m.id));
  const notGoing = members.filter((m) => out.has(m.id));
  const meGoing = !out.has(userId);
  const names = Object.fromEntries(members.map((m) => [m.id, m.display_name]));
  const days = tripDays(trip);

  const lodging = items.filter((i) => i.kind === "lodging");
  const itinerary = groupItinerary(items.filter((i) => i.kind === "itinerary"), days);
  const hasItinerary = itinerary.some((d) => d.items.length > 0);
  const info = items.filter((i) => i.kind === "info");
  const tz = tzCaption(trip.timezone, trip.start_date);

  // My own pending suggestions, described against what the page says now.
  const itemById = new Map(items.map((i) => [i.id, i]));
  const tripFields = { name: trip.name, destination: trip.destination, start_date: trip.start_date, end_date: trip.end_date, timezone: trip.timezone, summary: trip.summary };
  const viewOf = (r: TripChangeRequest): ChangeView => describeChange(r, { trip: tripFields, item: r.item_id ? (itemById.get(r.item_id) ?? null) : null });
  const pendingTrip = detail.mine.pending.filter((r) => r.target === "trip");
  const pendingCreates = (kind: TripItem["kind"]) => detail.mine.pending.filter((r) => r.target === "item" && r.action === "create" && r.payload.kind === kind);
  const pendingFor = (id: string) => detail.mine.pending.filter((r) => r.target === "item" && r.item_id === id);
  const canEdit = !readOnly;
  const pendingCards = (rs: TripChangeRequest[]) =>
    rs.map((r) => <PendingCard key={r.id} requestId={r.id} slug={trip.slug} view={viewOf(r)} />);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {planner && detail.waiting > 0 && (
        <Link href="/trips/review" className="flex items-center justify-between gap-3 rounded-2xl bg-terracotta-deep px-4 py-3 text-white no-underline hover:text-white">
          <span className="font-semibold">
            {detail.waiting} edit{detail.waiting === 1 ? "" : "s"} waiting for review
          </span>
          <span aria-hidden>Review →</span>
        </Link>
      )}

      {past && (
        <div role="status" className="space-y-2 rounded-2xl bg-sand p-4">
          <p className="font-semibold">{trip.archived_at ? "This trip was archived" : "This trip has happened"}</p>
          <p className="text-sm text-muted-foreground">
            {readOnly ? "It's read-only now." : "It's read-only for members. As a trip planner you can still edit it."}
          </p>
          {!trip.archived_at && (
            <Link
              href={`/posts/new?trip=${trip.slug}`}
              className={buttonVariants({ className: "text-white no-underline hover:text-white" })}
            >
              Post about this trip
            </Link>
          )}
        </div>
      )}

      <header className="space-y-4">
        {coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={coverUrl} alt="" className="h-40 w-full rounded-2xl object-cover sm:h-52" />
        )}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="page-title">{trip.name}</h1>
            <span className="rounded-full border-2 border-ink bg-cypress px-3 py-0.5 font-display text-sm font-semibold text-white">{countdownLabel(trip, now)}</span>
          </div>
          <p className="text-muted-foreground">
            {trip.destination && <>{trip.destination} · </>}
            {tripRange(trip)}
          </p>
        </div>

        <GoingControl tripId={trip.id} initialGoing={meGoing} disabled={readOnly} />

        {(canEdit || planner) && (
          <div className="flex flex-wrap gap-2">
            {canEdit && <EditTripButton tripId={trip.id} trip={tripFields} />}
            {planner && <ArchiveButton tripId={trip.id} archived={!!trip.archived_at} />}
            {planner && coverControls}
          </div>
        )}
        {pendingCards(pendingTrip)}

        <div className="space-y-3 rounded-[14px] border-2 border-ink bg-surface p-4 shadow-[0_3px_0_var(--line)]">
          <div className="space-y-1.5">
            <p className="text-sm font-bold">Going ({going.length})</p>
            <ul className="flex flex-wrap gap-1.5">
              {going.map((m) => (
                <li key={m.id} title={m.display_name}>
                  <MemberAvatar name={m.display_name} color={m.color} size={36} src={m.avatarUrl} />
                  <span className="sr-only">{m.display_name}</span>
                </li>
              ))}
            </ul>
          </div>
          {notGoing.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-muted-foreground">Not going ({notGoing.length})</p>
              <ul className="flex flex-wrap gap-1.5 opacity-45">
                {notGoing.map((m) => (
                  <li key={m.id} title={m.display_name}>
                    <MemberAvatar name={m.display_name} color={m.color} size={36} src={m.avatarUrl} />
                    <span className="sr-only">{m.display_name}, not going</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </header>

      {costs}

      {planning}

      {trip.summary && (
        <Section id="about" title="About">
          <p className="whitespace-pre-wrap text-[1.0625rem] leading-relaxed">{trip.summary}</p>
        </Section>
      )}

      <Section id="staying" title="Where we're staying" caption={lodging.length ? tz : undefined}>
        {lodging.length === 0 && pendingCreates("lodging").length === 0 ? <Empty>No place booked yet.</Empty> : null}
        {lodging.length > 0 && (
          <ul className="space-y-3">
            {lodging.map((i) => (
              <LodgingCard key={i.id} item={i}>
                {canEdit && <EditItemButton tripId={trip.id} item={i} days={days} />}
                {pendingCards(pendingFor(i.id))}
              </LodgingCard>
            ))}
          </ul>
        )}
        {pendingCards(pendingCreates("lodging"))}
        {canEdit && <AddItemButton tripId={trip.id} kind="lodging" days={days} />}
      </Section>

      <Section id="travel" title="Getting there and back">
        <TravelSection
          tripId={trip.id}
          people={going.map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }))}
          travel={travel}
          meId={userId}
          meGoing={meGoing}
          readOnly={readOnly}
        />
      </Section>

      <Section id="itinerary" title="Itinerary" caption={hasItinerary ? tz : undefined}>
        {!hasItinerary && pendingCreates("itinerary").length === 0 ? (
          <Empty>Nothing planned yet. Pin an idea or add something to a day.</Empty>
        ) : null}
        {hasItinerary && (
          <div className="space-y-5">
            {itinerary.map((d) => (
              <div key={d.day ?? "undated"} className="space-y-2">
                {d.items.length === 0 ? (
                  <p className="flex flex-wrap items-baseline gap-x-3 text-sm">
                    <span className="font-sans text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">{d.day ? fmtDateKey(d.day, "EEEE, MMM d") : "No day set"}</span>
                    <span className="text-muted-foreground">Free day</span>
                  </p>
                ) : (
                  <>
                    <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">{d.day ? fmtDateKey(d.day, "EEEE, MMM d") : "No day set"}</h3>
                    <ul className="space-y-2">
                      {d.items.map((i) => (
                        <li key={i.id} className="flex gap-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-3.5">
                          <span className="w-16 shrink-0 text-sm font-semibold text-cypress">{hasClockTime(i.starts_at) ? fmtLocalTime(i.starts_at) : "Anytime"}</span>
                          <span className="min-w-0 flex-1 space-y-1">
                            <span className="block font-semibold">{i.title}</span>
                            {i.location && <span className="block text-sm text-muted-foreground">{i.location}</span>}
                            {i.body && <span className="block whitespace-pre-wrap text-sm leading-snug">{i.body}</span>}
                            <ItemLink url={i.url} />
                            {canEdit && <EditItemButton tripId={trip.id} item={i} days={days} />}
                            {pendingCards(pendingFor(i.id))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
        {pendingCards(pendingCreates("itinerary"))}
        {canEdit && <AddItemButton tripId={trip.id} kind="itinerary" days={days} />}
      </Section>

      <Section id="ideas" title="Ideas">
        <IdeasSection tripId={trip.id} ideas={ideas} names={names} meId={userId} isPlanner={planner} days={days} readOnly={readOnly} />
      </Section>

      <Section id="good-to-know" title="Good to know">
        {info.length === 0 && pendingCreates("info").length === 0 ? <Empty>Nothing here yet, like what to pack.</Empty> : null}
        {info.length > 0 && (
          <ul className="space-y-3">
            {info.map((i) => (
              <li key={i.id} className="space-y-1 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4">
                <p className="font-semibold">{i.title}</p>
                {i.body && <p className="whitespace-pre-wrap text-sm leading-snug">{i.body}</p>}
                <ItemLink url={i.url} />
                {canEdit && <EditItemButton tripId={trip.id} item={i} days={days} />}
                {pendingCards(pendingFor(i.id))}
              </li>
            ))}
          </ul>
        )}
        {pendingCards(pendingCreates("info"))}
        {canEdit && <AddItemButton tripId={trip.id} kind="info" days={days} />}
      </Section>

      {detail.mine.reviewed.length > 0 && (
        <Section id="suggestions" title="Your suggestions">
          <ul className="space-y-2">
            {detail.mine.reviewed.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline gap-x-2 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] px-4 py-3 text-sm">
                <span className={r.status === "approved" ? "font-semibold text-cypress" : "font-semibold text-danger"}>{r.status === "approved" ? "Approved" : "Rejected"}</span>
                <span>{viewOf(r).heading}</span>
                {r.status === "rejected" && r.review_note && <span className="w-full text-muted-foreground">&ldquo;{r.review_note}&rdquo;</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
