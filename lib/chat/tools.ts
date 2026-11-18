import "server-only";
import { tool } from "ai";
import { z } from "zod";
import { findFreeWindows, freeMembersFor } from "@/lib/availability";
import { getAvailabilityData, getHomes, getMembers, getPlaces, getPlans, getTrips } from "@/lib/data";
import { rankPlacesForPeople } from "@/lib/geo";
import { CATEGORIES, fitsGroup, isOpenAt, placeCategories } from "@/lib/places";
import { addDaysKey, fmtRange, ptToDate } from "@/lib/time";
import { tripRange, upcomingTrips } from "@/lib/trips";
import type { Place } from "@/lib/types";

// Tools run on the server with the signed-in member's Supabase session.
// Privacy: nothing returned here contains busy labels, home coordinates or home
// labels. Walk times are plain numbers. Members are only ever "free" or "busy".

const MAX_DAYS = 14;
const DAY = 24 * 3600_000;

/** 'yyyy-MM-dd' means Pacific midnight; end dates are inclusive, so they run to the next midnight. */
function parseWhen(value: string, asEnd: boolean): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return ptToDate(asEnd ? addDaysKey(value, 1) : value, 0);
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error(`Couldn't read the date "${value}". Use YYYY-MM-DD or an ISO datetime.`);
  return d;
}

function resolveNames(
  names: string[] | undefined,
  members: { id: string; display_name: string }[],
): { ids: string[] | undefined; unknown: string[] } {
  if (!names || names.length === 0) return { ids: undefined, unknown: [] };
  const ids: string[] = [];
  const unknown: string[] = [];
  for (const n of names) {
    const m = members.find((x) => x.display_name.toLowerCase() === n.trim().toLowerCase());
    if (m) ids.push(m.id);
    else unknown.push(n);
  }
  return { ids, unknown };
}

const fail = (error: string) => ({ ok: false as const, error });

export function createChatTools() {
  return {
    get_members: tool({
      description:
        "List the group's members: id, display name, and whether they have a home pin on the map.",
      inputSchema: z.object({}),
      execute: async () => {
        const [members, homes] = await Promise.all([getMembers(), getHomes()]);
        const pinned = new Set(homes.map((h) => h.user_id));
        return {
          ok: true as const,
          members: members.map((m) => ({
            id: m.id,
            name: m.display_name,
            hasHomePin: pinned.has(m.id),
          })),
        };
      },
    }),

    find_free_windows: tool({
      description:
        "Find time windows when enough members are free. Always call this before proposing a time. Dates are Pacific; use YYYY-MM-DD or ISO datetimes. The range can span at most 14 days.",
      inputSchema: z.object({
        from: z.string().describe("Start of the search, e.g. 2026-11-14"),
        to: z.string().describe("End of the search (a plain date includes that whole day)"),
        minDurationMin: z.number().int().min(30).max(720).optional().describe("Default 60"),
        minPeople: z.number().int().min(1).max(50).optional().describe("Default 3"),
        memberNames: z.array(z.string()).optional().describe("Limit to these people"),
        earliestMin: z.number().int().min(0).max(1440).optional().describe("Minutes after midnight, default 480"),
        latestMin: z.number().int().min(0).max(1440).optional().describe("Minutes after midnight, default 1440"),
      }),
      execute: async (input) => {
        try {
          const members = await getMembers();
          const { ids, unknown } = resolveNames(input.memberNames, members);
          if (unknown.length > 0) {
            return fail(
              `No member named ${unknown.join(", ")}. Members are: ${members.map((m) => m.display_name).join(", ")}.`,
            );
          }
          const now = new Date();
          const from = parseWhen(input.from, false);
          const to = new Date(Math.min(parseWhen(input.to, true).getTime(), from.getTime() + MAX_DAYS * DAY));
          if (to <= from) return fail("`to` must be after `from`.");

          const data = await getAvailabilityData(from, to);
          const windows = findFreeWindows(
            {
              from: from < now ? now : from,
              to,
              minDurationMin: input.minDurationMin ?? 60,
              minPeople: Math.min(input.minPeople ?? 3, ids?.length ?? members.length),
              memberIds: ids,
              earliestMin: input.earliestMin,
              latestMin: input.latestMin,
            },
            data,
          ).slice(0, 8);

          const nameOf = new Map(members.map((m) => [m.id, m.display_name]));
          const pool = ids ?? members.map((m) => m.id);
          return {
            ok: true as const,
            searchedPeople: pool.length,
            windows: windows.map((w) => ({
              startsAt: w.start.toISOString(),
              endsAt: w.end.toISOString(),
              label: fmtRange(w.start, w.end),
              freeCount: w.freeMemberIds.length,
              freeNames: w.freeMemberIds.map((id) => nameOf.get(id)).filter(Boolean),
              notFreeNames: pool
                .filter((id) => !w.freeMemberIds.includes(id))
                .map((id) => nameOf.get(id))
                .filter(Boolean),
            })),
          };
        } catch (e) {
          return fail(e instanceof Error ? e.message : "Couldn't search availability.");
        }
      },
    }),

    search_places: tool({
      description:
        "Search the group's map places. A place matches a category when any of its categories fits. Returns up to 10 with their categories (main first), description, whether they are open at a given time, and average and maximum walk minutes for the given members (numbers only).",
      inputSchema: z.object({
        categories: z.array(z.enum(CATEGORIES.map((c) => c.value) as [string, ...string[]])).optional(),
        groupSize: z.number().int().min(1).max(200).optional(),
        indoorOnly: z.boolean().optional(),
        openAt: z.string().optional().describe("ISO datetime to check opening hours against"),
        forMemberNames: z.array(z.string()).optional().describe("Whose homes to measure walks from; default everyone"),
      }),
      execute: async (input) => {
        try {
          const [places, homes, members] = await Promise.all([getPlaces(), getHomes(), getMembers()]);
          const { ids, unknown } = resolveNames(input.forMemberNames, members);
          if (unknown.length > 0) {
            return fail(`No member named ${unknown.join(", ")}.`);
          }
          const openAt = input.openAt ? parseWhen(input.openAt, false) : null;
          const pool = ids ?? members.map((m) => m.id);
          const pins = pool.map((id) => homes.find((h) => h.user_id === id) ?? null);

          let list: Place[] = places;
          if (input.categories?.length) list = list.filter((p) => placeCategories(p).some((c) => input.categories!.includes(c)));
          if (input.indoorOnly) list = list.filter((p) => p.indoor);
          if (input.groupSize) list = list.filter((p) => fitsGroup(p, input.groupSize!));

          const ranked = rankPlacesForPeople(list, pins).map((r) => {
            const hoursFit = openAt
              ? !r.place.hours
                ? "always open"
                : isOpenAt(r.place.hours, openAt)
                  ? "open then"
                  : "closed then"
              : r.place.hours
                ? "has opening hours"
                : "always open";
            return { r, hoursFit };
          });
          // Open places first, then by walk (rankPlacesForPeople already sorted by walk).
          ranked.sort((a, b) => Number(a.hoursFit === "closed then") - Number(b.hoursFit === "closed then"));

          return {
            ok: true as const,
            places: ranked.slice(0, 10).map(({ r, hoursFit }) => ({
              id: r.place.id,
              name: r.place.name,
              category: r.place.category, // the main category
              categories: placeCategories(r.place), // all of them, main first
              description: r.place.description,
              indoor: r.place.indoor,
              goodForPeople: `${r.place.min_group} to ${r.place.max_group ?? "any"}`,
              hoursFit,
              avgWalkMin: r.counted > 0 ? r.avgWalk : null,
              maxWalkMin: r.counted > 0 ? r.maxWalk : null,
            })),
          };
        } catch (e) {
          return fail(e instanceof Error ? e.message : "Couldn't search places.");
        }
      },
    }),

    get_upcoming_plans: tool({
      description: "Plans happening in the next 14 days, with status and RSVP counts.",
      inputSchema: z.object({}),
      execute: async () => {
        const [plans, places] = await Promise.all([getPlans(), getPlaces()]);
        const now = new Date();
        const to = new Date(now.getTime() + MAX_DAYS * DAY);
        const nameOf = new Map(places.map((p) => [p.id, p.name]));
        return {
          ok: true as const,
          plans: plans
            .filter((p) => new Date(p.ends_at) > now && new Date(p.starts_at) < to)
            .map((p) => ({
              id: p.id,
              title: p.title,
              label: fmtRange(new Date(p.starts_at), new Date(p.ends_at)),
              where: (p.place_id && nameOf.get(p.place_id)) || p.custom_location,
              status: p.status,
              inCount: p.rsvps.filter((r) => r.response === "in").length,
              maybeCount: p.rsvps.filter((r) => r.response === "maybe").length,
              outCount: p.rsvps.filter((r) => r.response === "out").length,
              minIn: p.min_in,
            })),
        };
      },
    }),

    get_trips: tool({
      description:
        "Upcoming trips: name, slug and dates only. Call this when the person is planning a meeting about a trip, then pass the slug to draft_plan.",
      inputSchema: z.object({}),
      execute: async () => {
        const trips = upcomingTrips(await getTrips());
        return {
          ok: true as const,
          trips: trips.map((t) => ({ name: t.name, slug: t.slug, startDate: t.start_date, endDate: t.end_date, dates: tripRange(t) })),
        };
      },
    }),

    draft_plan: tool({
      description:
        "Draft a plan for the member to post. This writes nothing; it validates the draft and returns it. Tell the member to tap \"Post plan\".",
      inputSchema: z.object({
        title: z.string().min(1).max(80),
        startsAt: z.string().describe("ISO datetime, from find_free_windows"),
        endsAt: z.string().describe("ISO datetime"),
        placeId: z.string().optional().describe("A place id from search_places"),
        customLocation: z.string().max(80).optional().describe("Only when no map place fits"),
        description: z.string().max(500).optional(),
        minIn: z.number().int().min(1).max(50).default(3),
        trip: z.string().max(40).optional().describe("A trip slug from get_trips, when this is a meeting about that trip"),
      }),
      execute: async (input) => {
        try {
          const startsAt = parseWhen(input.startsAt, false);
          const endsAt = parseWhen(input.endsAt, false);
          if (endsAt <= startsAt) return fail("The end time has to be after the start.");

          const places = await getPlaces();
          const place = input.placeId ? places.find((p) => p.id === input.placeId) : undefined;
          if (input.placeId && !place) {
            return fail("That placeId isn't on the map. Use an id from search_places or a customLocation.");
          }
          if (!place && !input.customLocation?.trim()) {
            return fail("Give a placeId from search_places or a customLocation.");
          }

          let trip: { id: string; name: string; slug: string } | undefined;
          if (input.trip) {
            trip = upcomingTrips(await getTrips()).find((t) => t.slug === input.trip);
            if (!trip) return fail("That trip isn't upcoming. Use a slug from get_trips, or leave trip out.");
          }

          const data = await getAvailabilityData(startsAt, endsAt);
          const freeIds = freeMembersFor(startsAt, endsAt, data);
          const nameOf = new Map(data.members.map((m) => [m.id, m.name]));
          return {
            ok: true as const,
            draft: {
              title: input.title.trim(),
              startsAt: startsAt.toISOString(),
              endsAt: endsAt.toISOString(),
              placeId: place?.id ?? null,
              placeName: place?.name ?? null,
              customLocation: place ? null : input.customLocation!.trim(),
              description: input.description?.trim() ?? "",
              minIn: input.minIn,
              tripId: trip?.id ?? null,
              tripName: trip?.name ?? null,
              tripSlug: trip?.slug ?? null,
              label: fmtRange(startsAt, endsAt),
              freeCount: freeIds.length,
              memberCount: data.members.length,
              notFreeNames: data.members.filter((m) => !freeIds.includes(m.id)).map((m) => nameOf.get(m.id)),
            },
          };
        } catch (e) {
          return fail(e instanceof Error ? e.message : "Couldn't draft that plan.");
        }
      },
    }),
  };
}

export type ChatTools = ReturnType<typeof createChatTools>;
