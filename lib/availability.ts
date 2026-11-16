import {
  GRID_END_MIN,
  GRID_START_MIN,
  SLOT_MIN,
  addDaysKey,
  ptDateKey,
  ptDow,
  ptToDate,
} from "./time";

// Pure availability logic. No database, no clock (except an injectable `now`).
// A member is busy in a slot if a weekly block, a one-off conflict, or a
// confirmed plan they RSVP'd "in" to covers it. Otherwise they are free.

export type Member = { id: string; name: string };

export type BusyBlock = {
  userId: string;
  dayOfWeek: number; // 0 = Monday ... 6 = Sunday
  startMin: number;
  endMin: number;
  label?: string | null;
};

export type Conflict = {
  userId: string;
  startsAt: Date;
  endsAt: Date;
  label?: string | null;
};

export type ConfirmedPlan = {
  id?: string;
  title?: string;
  startsAt: Date;
  endsAt: Date;
  inUserIds: string[];
};

/** "Free at this time on this date, even though my weekly schedule says busy." */
export type Skip = {
  userId: string;
  dateKey: string; // Pacific calendar day, yyyy-MM-dd
  startMin: number;
  endMin: number;
};

export type AvailabilityData = {
  members: Member[];
  busyBlocks: BusyBlock[];
  conflicts: Conflict[];
  confirmedPlans: ConfirmedPlan[];
  skips?: Skip[];
};

export type FreeWindow = { start: Date; end: Date; freeMemberIds: string[] };

export type Slot = {
  start: Date;
  end: Date;
  dateKey: string; // Pacific calendar day
  dayIndex: number; // 0 = Monday
  startMin: number; // minutes after Pacific midnight
};

export type BusyReason = "weekly" | "conflict" | "plan";

export type SlotAvailability = {
  slot: Slot;
  freeIds: string[];
  busy: { userId: string; reason: BusyReason; label: string | null }[];
};

export type SlotOptions = {
  now?: Date;
  includePast?: boolean;
  earliestMin?: number;
  latestMin?: number;
};

const MS_MIN = 60_000;

/** 30-minute slots from `from` (inclusive) to `to` (exclusive), Pacific time. */
export function buildSlots(from: Date, to: Date, opts: SlotOptions = {}): Slot[] {
  const now = opts.now ?? new Date();
  const earliest = Math.max(
    GRID_START_MIN,
    Math.ceil((opts.earliestMin ?? GRID_START_MIN) / SLOT_MIN) * SLOT_MIN,
  );
  const latest = Math.min(
    GRID_END_MIN,
    Math.floor((opts.latestMin ?? GRID_END_MIN) / SLOT_MIN) * SLOT_MIN,
  );
  const slots: Slot[] = [];
  if (to <= from) return slots;

  const lastKey = ptDateKey(new Date(to.getTime() - 1));
  for (
    let key = ptDateKey(from);
    key <= lastKey;
    key = addDaysKey(key, 1)
  ) {
    const dayIndex = ptDow(ptToDate(key, 720));
    for (let m = earliest; m + SLOT_MIN <= latest; m += SLOT_MIN) {
      const start = ptToDate(key, m);
      if (start < from || start >= to) continue;
      if (!opts.includePast && start < now) continue;
      slots.push({
        start,
        end: ptToDate(key, m + SLOT_MIN),
        dateKey: key,
        dayIndex,
        startMin: m,
      });
    }
  }
  return slots;
}

/** For every slot, who is free and who is busy (and why). */
export function computeSlotAvailability(
  slots: Slot[],
  data: AvailabilityData,
  memberIds?: string[],
): SlotAvailability[] {
  const ids = memberIds ?? data.members.map((m) => m.id);
  const idSet = new Set(ids);

  const blocksByUserDay = new Map<string, BusyBlock[]>();
  for (const b of data.busyBlocks) {
    if (!idSet.has(b.userId)) continue;
    const k = `${b.userId}:${b.dayOfWeek}`;
    const list = blocksByUserDay.get(k);
    if (list) list.push(b);
    else blocksByUserDay.set(k, [b]);
  }
  const conflictsByUser = new Map<string, Conflict[]>();
  for (const c of data.conflicts) {
    if (!idSet.has(c.userId)) continue;
    const list = conflictsByUser.get(c.userId);
    if (list) list.push(c);
    else conflictsByUser.set(c.userId, [c]);
  }
  const skipsByUserDay = new Map<string, Skip[]>();
  for (const s of data.skips ?? []) {
    if (!idSet.has(s.userId)) continue;
    const k = `${s.userId}:${s.dateKey}`;
    const list = skipsByUserDay.get(k);
    if (list) list.push(s);
    else skipsByUserDay.set(k, [s]);
  }
  const plansByUser = new Map<string, ConfirmedPlan[]>();
  for (const p of data.confirmedPlans) {
    for (const uid of p.inUserIds) {
      if (!idSet.has(uid)) continue;
      const list = plansByUser.get(uid);
      if (list) list.push(p);
      else plansByUser.set(uid, [p]);
    }
  }

  return slots.map((slot) => {
    const freeIds: string[] = [];
    const busy: SlotAvailability["busy"] = [];
    for (const userId of ids) {
      const block = blocksByUserDay
        .get(`${userId}:${slot.dayIndex}`)
        ?.find((b) => b.startMin <= slot.startMin && slot.startMin < b.endMin);
      // A skip frees one date's slot from the weekly schedule; conflicts and plans still apply.
      const skipped =
        !!block &&
        !!skipsByUserDay
          .get(`${userId}:${slot.dateKey}`)
          ?.some((s) => s.startMin <= slot.startMin && slot.startMin < s.endMin);
      if (block && !skipped) {
        busy.push({ userId, reason: "weekly", label: block.label ?? null });
        continue;
      }
      const conflict = conflictsByUser
        .get(userId)
        ?.find((c) => c.startsAt < slot.end && c.endsAt > slot.start);
      if (conflict) {
        busy.push({ userId, reason: "conflict", label: conflict.label ?? null });
        continue;
      }
      const plan = plansByUser
        .get(userId)
        ?.find((p) => p.startsAt < slot.end && p.endsAt > slot.start);
      if (plan) {
        busy.push({ userId, reason: "plan", label: plan.title ?? null });
        continue;
      }
      freeIds.push(userId);
    }
    return { slot, freeIds, busy };
  });
}

export type FindFreeWindowsInput = {
  from: Date;
  to: Date; // max 14 days after `from`
  minDurationMin?: number; // default 60
  minPeople?: number; // default 3
  memberIds?: string[]; // default: all members
  earliestMin?: number; // default 480
  latestMin?: number; // default 1440
  now?: Date; // injectable clock for tests
};

const MAX_RANGE_MS = 14 * 24 * 60 * MS_MIN;

/**
 * Windows where at least `minPeople` members are free for at least
 * `minDurationMin`. Within a window the free set is the running intersection of
 * each slot's free members, so a member who drops out partway is excluded.
 * Sorted by number of free members (desc), then start time (asc).
 */
export function findFreeWindows(
  input: FindFreeWindowsInput,
  data: AvailabilityData,
): FreeWindow[] {
  const minDuration = input.minDurationMin ?? 60;
  const minPeople = Math.max(1, input.minPeople ?? 3);
  const to = new Date(
    Math.min(input.to.getTime(), input.from.getTime() + MAX_RANGE_MS),
  );

  const slots = buildSlots(input.from, to, {
    now: input.now,
    earliestMin: input.earliestMin,
    latestMin: input.latestMin,
  });
  const avail = computeSlotAvailability(slots, data, input.memberIds);

  const windows: FreeWindow[] = [];
  let cur: { start: Date; end: Date; ids: Set<string>; dateKey: string } | null =
    null;

  const close = () => {
    if (!cur) return;
    const minutes = (cur.end.getTime() - cur.start.getTime()) / MS_MIN;
    if (minutes >= minDuration) {
      windows.push({
        start: cur.start,
        end: cur.end,
        freeMemberIds: [...cur.ids],
      });
    }
    cur = null;
  };

  for (const a of avail) {
    const free = new Set(a.freeIds);
    if (
      cur &&
      cur.dateKey === a.slot.dateKey &&
      cur.end.getTime() === a.slot.start.getTime()
    ) {
      const inter = new Set([...cur.ids].filter((id) => free.has(id)));
      if (inter.size >= minPeople) {
        cur.ids = inter;
        cur.end = a.slot.end;
        continue;
      }
    }
    close();
    if (free.size >= minPeople) {
      cur = {
        start: a.slot.start,
        end: a.slot.end,
        ids: free,
        dateKey: a.slot.dateKey,
      };
    }
  }
  close();

  windows.sort(
    (x, y) =>
      y.freeMemberIds.length - x.freeMemberIds.length ||
      x.start.getTime() - y.start.getTime(),
  );
  return windows;
}

/** Is this one member free for the whole span [start, end)? */
export function isMemberFree(
  userId: string,
  start: Date,
  end: Date,
  data: AvailabilityData,
): boolean {
  const slots = buildSlots(start, end, { includePast: true });
  // Spans that fall outside the 08:00-24:00 grid still count conflicts and plans.
  const spanBusy =
    data.conflicts.some(
      (c) => c.userId === userId && c.startsAt < end && c.endsAt > start,
    ) ||
    data.confirmedPlans.some(
      (p) => p.inUserIds.includes(userId) && p.startsAt < end && p.endsAt > start,
    );
  if (spanBusy) return false;
  const avail = computeSlotAvailability(slots, data, [userId]);
  return avail.every((a) => a.freeIds.length === 1);
}

/** Members free for the whole span [start, end). */
export function freeMembersFor(
  start: Date,
  end: Date,
  data: AvailabilityData,
): string[] {
  return data.members
    .filter((m) => isMemberFree(m.id, start, end, data))
    .map((m) => m.id);
}
