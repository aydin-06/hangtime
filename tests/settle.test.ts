import { describe, expect, it } from "vitest";
import { balances, settleUp, type Transfer } from "@/lib/trips/settle";

const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

/** Applies payments to balances; everyone should end at zero. */
function applied(b: Map<string, number>, transfers: Transfer[]) {
  const out = new Map(b);
  for (const t of transfers) {
    out.set(t.from, (out.get(t.from) ?? 0) + t.cents);
    out.set(t.to, (out.get(t.to) ?? 0) - t.cents);
  }
  return out;
}

/** A small seeded random number generator, so the random test is repeatable. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe("balances", () => {
  it("adds what each person paid, minus their shares, and adjusts for payments made", () => {
    const b = balances(
      [{ paidBy: "max", amountCents: 9000 }],
      [
        { userId: "max", shareCents: 3000 },
        { userId: "jo", shareCents: 3000 },
        { userId: "sam", shareCents: 3000 },
      ],
      [{ from: "jo", to: "max", cents: 1000 }],
    );
    expect(b.get("max")).toBe(9000 - 3000 - 1000);
    expect(b.get("jo")).toBe(-3000 + 1000);
    expect(b.get("sam")).toBe(-3000);
    expect(sum(b)).toBe(0);
  });
  it("is empty with nothing recorded", () => {
    expect(balances([], [], []).size).toBe(0);
  });
});

describe("settleUp", () => {
  const order = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];

  it("needs no payments when everyone is square", () => {
    expect(settleUp(new Map([["a", 0], ["b", 0]]), order)).toEqual([]);
    expect(settleUp(new Map(), order)).toEqual([]);
  });
  it("makes one payment between two people", () => {
    expect(settleUp(new Map([["a", 1000], ["b", -1000]]), order)).toEqual([{ from: "b", to: "a", cents: 1000 }]);
  });
  it("uses 2 payments, not 3, when A owes B $10 and C owes D $10", () => {
    const b = new Map([["a", -1000], ["b", 1000], ["c", -1000], ["d", 1000]]);
    const t = settleUp(b, order);
    expect(t).toHaveLength(2);
    expect(t).toEqual(expect.arrayContaining([{ from: "a", to: "b", cents: 1000 }, { from: "c", to: "d", cents: 1000 }]));
  });
  it("collapses a chain (A owes B, B owes C, same amount) into one payment", () => {
    // A owes B $10 and B owes C $10: B is square, A owes C.
    const b = balances([], [], []);
    b.set("a", -1000);
    b.set("b", 0);
    b.set("c", 1000);
    expect(settleUp(b, order)).toEqual([{ from: "a", to: "c", cents: 1000 }]);
  });
  it("finds the fewest payments, which plain pairing of biggest debts can miss", () => {
    // {A, B} is its own group (+5, -5); {C, D, E} is another (+3, +4, -7). That is 1 + 2 = 3 payments.
    // Pairing the biggest debt with the biggest credit across everyone takes 4.
    const b = new Map([["a", 500], ["b", -500], ["c", 300], ["d", 400], ["e", -700]]);
    const t = settleUp(b, order);
    expect(t).toHaveLength(3);
    for (const v of applied(b, t).values()) expect(v).toBe(0);
  });
  it("splits several separate groups apart", () => {
    const b = new Map([["a", 100], ["b", -100], ["c", 250], ["d", -250], ["e", 40], ["f", -40]]);
    expect(settleUp(b, order)).toHaveLength(3);
  });
  it("never needs more than n - 1 payments, and always lands everyone on zero (ten random people)", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const rand = rng(seed);
      const ids = order.slice(0, 10);
      const b = new Map<string, number>();
      let total = 0;
      for (const id of ids.slice(0, 9)) {
        const v = Math.round((rand() - 0.5) * 200_000);
        b.set(id, v);
        total += v;
      }
      b.set("j", -total);
      expect(sum(b)).toBe(0);
      const t = settleUp(b, ids);
      expect(t.length).toBeLessThanOrEqual(9);
      for (const v of applied(b, t).values()) expect(v).toBe(0);
      for (const p of t) {
        expect(p.cents).toBeGreaterThan(0);
        expect(p.from).not.toBe(p.to);
      }
    }
  });
  it("gives the same payments for the same input in a different order", () => {
    const pairs: [string, number][] = [["a", 500], ["b", -500], ["c", 300], ["d", 400], ["e", -700], ["f", 0]];
    const one = settleUp(new Map(pairs), order);
    const two = settleUp(new Map([...pairs].reverse()), order);
    const three = settleUp(new Map([pairs[3], pairs[0], pairs[5], pairs[4], pairs[2], pairs[1]]), order);
    expect(two).toEqual(one);
    expect(three).toEqual(one);
  });
  it("still settles everyone when more than 16 people have a balance (at most n - 1 payments)", () => {
    const ids = Array.from({ length: 20 }, (_, i) => `p${String(i).padStart(2, "0")}`);
    const b = new Map<string, number>();
    const rand = rng(7);
    let total = 0;
    for (const id of ids.slice(0, 19)) {
      const v = Math.round((rand() - 0.5) * 100_000) || 1;
      b.set(id, v);
      total += v;
    }
    b.set(ids[19], -total);
    const t = settleUp(b, ids);
    expect(t.length).toBeLessThanOrEqual(19);
    for (const v of applied(b, t).values()) expect(v).toBe(0);
  });
  it("handles exactly 16 people with the exact search", () => {
    const ids = Array.from({ length: 16 }, (_, i) => `q${String(i).padStart(2, "0")}`);
    // Eight separate pairs: the fewest payments is 8.
    const b = new Map<string, number>();
    for (let i = 0; i < 16; i += 2) {
      b.set(ids[i], 100 * (i + 1));
      b.set(ids[i + 1], -100 * (i + 1));
    }
    const t = settleUp(b, ids);
    expect(t).toHaveLength(8);
    for (const v of applied(b, t).values()) expect(v).toBe(0);
  });
});
