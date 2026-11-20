import { formatMoney } from "@/lib/money";
import { ptDateKey } from "@/lib/time";
import type { Transfer } from "@/lib/trips/settle";

export type Expense = {
  id: string;
  description: string;
  amountCents: number;
  paidBy: string;
  spentOn: string; // yyyy-MM-dd
  createdBy: string | null;
  createdAt: string;
  shares: { userId: string; shareCents: number }[];
};

export type Payment = {
  id: string;
  from: string;
  to: string;
  cents: number;
  createdBy: string | null;
  createdAt: string;
};

export type TripCosts = { currency: string; expenses: Expense[]; payments: Payment[] };

/** The currencies a planner can pick for a trip. */
export const CURRENCIES = ["USD", "BRL", "EUR", "MXN", "CAD", "GBP"] as const;

export const totalSpent = (expenses: Expense[]) => expenses.reduce((s, e) => s + e.amountCents, 0);

export type Position = { state: "owed" | "owe" | "square"; cents: number };

/** "You're owed $120.00", "You owe $64.20" or "You're all square", from the viewer's balance. */
export function positionOf(balance: Map<string, number>, me: string): Position {
  const b = balance.get(me) ?? 0;
  return b > 0 ? { state: "owed", cents: b } : b < 0 ? { state: "owe", cents: -b } : { state: "square", cents: 0 };
}

export function positionText(p: Position, currency: string): string {
  if (p.state === "owed") return `You're owed ${formatMoney(p.cents, currency)}`;
  if (p.state === "owe") return `You owe ${formatMoney(p.cents, currency)}`;
  return "You're all square";
}

/** The viewer's share of an expense, or null when they are not in it. */
export function yourShare(e: Expense, me: string): number | null {
  return e.shares.find((s) => s.userId === me)?.shareCents ?? null;
}

/** Who may edit or delete an expense: who added it, who paid it, an admin or a trip planner. */
export const canEditExpense = (e: Pick<Expense, "createdBy" | "paidBy">, me: string, planner: boolean) =>
  planner || e.createdBy === me || e.paidBy === me;

/** Who may mark a payment as paid: the two people, an admin or a trip planner. */
export const canMarkPaid = (t: Pick<Transfer, "from" | "to">, me: string, planner: boolean) => planner || t.from === me || t.to === me;

/** Payments that involve the viewer first; the rest keep their order. */
export function viewerFirst(transfers: Transfer[], me: string): Transfer[] {
  const mine = transfers.filter((t) => t.from === me || t.to === me);
  return [...mine, ...transfers.filter((t) => t.from !== me && t.to !== me)];
}

/** The date a new expense starts on: today if it is within the trip, otherwise the trip's first day. */
export function defaultSpentOn(trip: { start_date: string; end_date: string }, today: string): string {
  return today >= trip.start_date && today <= trip.end_date ? today : trip.start_date;
}

/** "$46.66 each · 9 people (a cent more for some)", live under the split list. */
export function splitSummary(amountCents: number, people: number, currency: string): string {
  if (people < 1) return "Pick at least one person";
  const each = Math.floor(amountCents / people);
  const even = amountCents % people === 0;
  const who = `${people} ${people === 1 ? "person" : "people"}`;
  if (people === 1) return `${formatMoney(amountCents, currency)} · ${who}`;
  return `${formatMoney(each, currency)} each · ${who}${even ? "" : " (a cent more for some)"}`;
}

export type LedgerRow =
  | { kind: "expense"; id: string; day: string; at: string; expense: Expense }
  | { kind: "payment"; id: string; day: string; at: string; payment: Payment };

/** Expenses and recorded payments together, newest first: by date, then by when they were added. */
export function ledgerRows(costs: Pick<TripCosts, "expenses" | "payments">): LedgerRow[] {
  const rows: LedgerRow[] = [
    ...costs.expenses.map((expense): LedgerRow => ({ kind: "expense", id: expense.id, day: expense.spentOn, at: expense.createdAt, expense })),
    ...costs.payments.map((payment): LedgerRow => ({ kind: "payment", id: payment.id, day: ptDateKey(new Date(payment.createdAt)), at: payment.createdAt, payment })),
  ];
  return rows.sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at) || (a.id < b.id ? 1 : -1));
}

/** "Tahoe settle up: Jo pays Max $64.20, Sam pays Max $30.00." for the group chat. */
export function settleUpMessage(tripName: string, transfers: Transfer[], names: Record<string, string>, currency: string): string {
  if (transfers.length === 0) return `${tripName} settle up: everyone's square.`;
  const parts = transfers.map((t) => `${names[t.from] ?? "Someone"} pays ${names[t.to] ?? "someone"} ${formatMoney(t.cents, currency)}`);
  return `${tripName} settle up: ${parts.join(", ")}.`;
}

/** Splits members into the ones shown ticked by default (going, plus anyone already in the expense) and the rest. */
export function splitGroups<M extends { id: string }>(members: M[], goingIds: Set<string>, alreadyIn: string[] = []): { main: M[]; others: M[] } {
  const inSet = new Set(alreadyIn);
  return {
    main: members.filter((m) => goingIds.has(m.id) || inSet.has(m.id)),
    others: members.filter((m) => !goingIds.has(m.id) && !inSet.has(m.id)),
  };
}
