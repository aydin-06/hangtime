import type { AvailabilityData } from "./availability";

// Availability holds Date objects; React Server Components can pass Dates to
// client components, but ISO strings keep the payload plain and predictable.

export type SerializedAvailability = {
  members: AvailabilityData["members"];
  busyBlocks: AvailabilityData["busyBlocks"];
  conflicts: { userId: string; startsAt: string; endsAt: string; label: string | null }[];
  skips?: AvailabilityData["skips"];
  confirmedPlans: {
    id?: string;
    title?: string;
    startsAt: string;
    endsAt: string;
    inUserIds: string[];
  }[];
};

export function serializeAvailability(d: AvailabilityData): SerializedAvailability {
  return {
    members: d.members,
    busyBlocks: d.busyBlocks,
    skips: d.skips ?? [],
    conflicts: d.conflicts.map((c) => ({
      userId: c.userId,
      startsAt: c.startsAt.toISOString(),
      endsAt: c.endsAt.toISOString(),
      label: c.label ?? null,
    })),
    confirmedPlans: d.confirmedPlans.map((p) => ({
      id: p.id,
      title: p.title,
      startsAt: p.startsAt.toISOString(),
      endsAt: p.endsAt.toISOString(),
      inUserIds: p.inUserIds,
    })),
  };
}

export function deserializeAvailability(s: SerializedAvailability): AvailabilityData {
  return {
    members: s.members,
    busyBlocks: s.busyBlocks,
    skips: s.skips ?? [],
    conflicts: s.conflicts.map((c) => ({
      userId: c.userId,
      startsAt: new Date(c.startsAt),
      endsAt: new Date(c.endsAt),
      label: c.label,
    })),
    confirmedPlans: s.confirmedPlans.map((p) => ({
      id: p.id,
      title: p.title,
      startsAt: new Date(p.startsAt),
      endsAt: new Date(p.endsAt),
      inUserIds: p.inUserIds,
    })),
  };
}
