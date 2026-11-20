export type Transfer = { from: string; to: string; cents: number };

/** Up to this many people with a balance, the fewest possible payments are found exactly. */
export const EXACT_LIMIT = 16;

/**
 * What the group owes each person, in cents (negative: they owe the group):
 * plus every expense they paid, minus every share they owe, plus every settlement they paid out and minus
 * every settlement they received. The balances always add up to zero.
 */
export function balances(
  expenses: { paidBy: string; amountCents: number }[],
  shares: { userId: string; shareCents: number }[],
  settlements: { from: string; to: string; cents: number }[],
): Map<string, number> {
  const out = new Map<string, number>();
  const add = (id: string, cents: number) => out.set(id, (out.get(id) ?? 0) + cents);
  for (const e of expenses) add(e.paidBy, e.amountCents);
  for (const s of shares) add(s.userId, -s.shareCents);
  for (const s of settlements) {
    add(s.from, s.cents);
    add(s.to, -s.cents);
  }
  return out;
}

/**
 * The fewest payments that get everyone square. `order` lists the member ids (by name) so the answer never
 * changes between page loads.
 *
 * The fewest payments is the number of people with a balance, minus the most separate groups whose balances
 * each add up to zero (a group of k people needs k − 1 payments). For up to 16 people that grouping is found
 * exactly with a table over subsets; with more, everyone is settled as one group (at most n − 1 payments).
 * Inside a group, the person who owes the most pays the person owed the most, repeatedly.
 */
export function settleUp(balance: Map<string, number>, order: string[]): Transfer[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  const people = [...balance]
    .filter(([, c]) => c !== 0)
    .sort(([a], [b]) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity) || (a < b ? -1 : a > b ? 1 : 0))
    .map(([id, cents]) => ({ id, cents }));
  if (people.length < 2) return [];

  const groups = people.length <= EXACT_LIMIT ? zeroSumGroups(people.map((p) => p.cents)) : [people.map((_, i) => i)];
  const out: Transfer[] = [];
  for (const g of groups) out.push(...settleGroup(g.map((i) => people[i])));
  return out;
}

/** The largest set of disjoint groups, covering everyone, that each add up to zero. Indexes into `cents`. */
function zeroSumGroups(cents: number[]): number[][] {
  const n = cents.length;
  const full = (1 << n) - 1;
  const sum = new Float64Array(full + 1);
  const best = new Int8Array(full + 1); // most zero-sum prefixes of any ordering of this set
  const last = new Int8Array(full + 1); // which person was added last in the best ordering
  for (let mask = 1; mask <= full; mask++) {
    const low = 31 - Math.clz32(mask & -mask);
    sum[mask] = sum[mask & (mask - 1)] + cents[low];
    let bestHere = -1;
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue;
      const v = best[mask ^ (1 << i)];
      if (v > bestHere) {
        bestHere = v;
        last[mask] = i;
      }
    }
    best[mask] = bestHere + (sum[mask] === 0 ? 1 : 0);
  }
  // Walk the best ordering back from the full set; each zero-sum prefix ends a group.
  const reversed: { who: number; zero: boolean }[] = [];
  for (let mask = full; mask; mask ^= 1 << last[mask]) reversed.push({ who: last[mask], zero: sum[mask] === 0 });
  const groups: number[][] = [];
  let current: number[] = [];
  for (let k = reversed.length - 1; k >= 0; k--) {
    current.push(reversed[k].who);
    if (reversed[k].zero) {
      groups.push(current.sort((a, b) => a - b));
      current = [];
    }
  }
  return groups;
}

/** Settles one group whose balances add up to zero with at most (people − 1) payments. */
function settleGroup(group: { id: string; cents: number }[]): Transfer[] {
  const left = group.map((p) => ({ ...p }));
  const out: Transfer[] = [];
  for (;;) {
    let debtor = -1;
    let creditor = -1;
    for (let i = 0; i < left.length; i++) {
      if (left[i].cents < 0 && (debtor < 0 || left[i].cents < left[debtor].cents)) debtor = i;
      if (left[i].cents > 0 && (creditor < 0 || left[i].cents > left[creditor].cents)) creditor = i;
    }
    if (debtor < 0 || creditor < 0) break;
    const cents = Math.min(-left[debtor].cents, left[creditor].cents);
    out.push({ from: left[debtor].id, to: left[creditor].id, cents });
    left[debtor].cents += cents;
    left[creditor].cents -= cents;
  }
  return out;
}
