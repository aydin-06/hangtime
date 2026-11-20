"use client";

import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Plus, Send, Sun } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { WaveMark } from "@/components/ui/WaveMark";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { ExpenseSheet, type CostMember } from "@/components/trips/ExpenseSheet";
import { PaymentSheet } from "@/components/trips/PaymentSheet";
import { setCurrency, undoPayment } from "@/lib/actions/trip-costs";
import { formatMoney } from "@/lib/money";
import { fmtDateKey } from "@/lib/time";
import {
  CURRENCIES,
  canEditExpense,
  canMarkPaid,
  ledgerRows,
  positionOf,
  positionText,
  settleUpMessage,
  totalSpent,
  viewerFirst,
  yourShare,
  type Expense,
  type Payment,
  type TripCosts,
} from "@/lib/trips/costs";
import { balances, settleUp, type Transfer } from "@/lib/trips/settle";
import { whatsappUrl } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

const POSITION_STYLE = {
  owed: "bg-[#E3F1E8] text-[#184A2E]",
  owe: "bg-[#FFE4DC] text-[#8A2E17]",
  square: "bg-sand text-ink",
} as const;

/**
 * Who paid what on a trip, who owes whom, and the fewest payments to get everyone square. Costs stay open after
 * the trip ends: on an archived trip adding, editing and deleting expenses are hidden, but "Mark paid" still works.
 */
export function CostsSection({
  tripId,
  tripName,
  trip,
  archived,
  costs,
  members,
  goingIds,
  meId,
  planner,
  today,
}: {
  tripId: string;
  tripName: string;
  trip: { start_date: string; end_date: string };
  archived: boolean;
  costs: TripCosts;
  members: CostMember[];
  goingIds: string[];
  meId: string;
  planner: boolean;
  today: string;
}) {
  const { currency, expenses, payments } = costs;
  const [target, setTarget] = useState<Expense | "new" | null>(null);
  const [paying, setPaying] = useState<Transfer | null>(null);
  const [removing, setRemoving] = useState<Payment | null>(null);
  const [editingCurrency, setEditingCurrency] = useState(false);

  const names = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m.name])), [members]);
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const order = useMemo(() => [...members].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || (a.id < b.id ? -1 : 1)).map((m) => m.id), [members]);

  const balance = useMemo(
    () =>
      balances(
        expenses.map((e) => ({ paidBy: e.paidBy, amountCents: e.amountCents })),
        expenses.flatMap((e) => e.shares),
        payments.map((p) => ({ from: p.from, to: p.to, cents: p.cents })),
      ),
    [expenses, payments],
  );
  const transfers = useMemo(() => viewerFirst(settleUp(balance, order), meId), [balance, order, meId]);
  const position = positionOf(balance, meId);
  const rows = useMemo(() => ledgerRows(costs), [costs]);
  const total = totalSpent(expenses);
  const canChangeCurrency = planner && expenses.length === 0;

  const face = (id: string, size = 26) => {
    const m = byId.get(id);
    return <MemberAvatar name={m?.name ?? "?"} color={m?.color ?? "#999999"} size={size} src={m?.avatarUrl} />;
  };

  return (
    <section aria-labelledby="costs" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="costs" className="section-label">
          Costs <WaveMark />
        </h2>
        {!archived && (
          <Button type="button" className="h-11 rounded-full" onClick={() => setTarget("new")}>
            <Plus aria-hidden /> Add expense
          </Button>
        )}
      </div>

      {/* Summary */}
      <div className="space-y-2 rounded-[14px] border-2 border-ink bg-surface p-4 shadow-[0_3px_0_var(--line)]">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div>
            <p className="text-sm font-semibold text-muted-foreground">Total spent</p>
            <p className="font-display text-[1.75rem] font-bold leading-tight">{formatMoney(total, currency)}</p>
          </div>
          {expenses.length > 0 && (
            <span className={cn("rounded-full px-3.5 py-1.5 text-sm font-bold", POSITION_STYLE[position.state])}>{positionText(position, currency)}</span>
          )}
        </div>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          Amounts in {currency}
          {canChangeCurrency && (
            <>
              {editingCurrency ? (
                <CurrencyPicker tripId={tripId} currency={currency} onDone={() => setEditingCurrency(false)} />
              ) : (
                <button type="button" className="inline-flex min-h-8 items-center font-bold text-terracotta-deep underline-offset-4 hover:underline" onClick={() => setEditingCurrency(true)}>
                  Change
                </button>
              )}
            </>
          )}
        </p>
      </div>

      {/* Settle up */}
      {expenses.length > 0 && (
        <div className="space-y-3 rounded-[14px] border-2 border-ink bg-surface p-4 shadow-[3px_3px_0_var(--palm)]">
          <div>
            <h3 className="font-display text-xl font-semibold">Settle up</h3>
            <p className="text-sm text-muted-foreground">The fewest payments to get everyone square.</p>
          </div>
          {transfers.length === 0 ? (
            <p className="flex items-center gap-2 font-semibold">
              <span className="flex size-8 items-center justify-center rounded-full border-2 border-ink bg-sun">
                <Sun className="size-4 text-ink" aria-hidden />
              </span>
              Everyone&apos;s square.
            </p>
          ) : (
            <ul className="space-y-2">
              {transfers.map((t) => (
                <li key={`${t.from}-${t.to}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-sand px-3 py-2.5">
                  {/* The names get a full line, so a long name never squeezes the amount or the button. */}
                  <span className="flex w-full items-center gap-2">
                    {face(t.from)}
                    <span className="min-w-0 font-semibold">
                      {names[t.from] ?? "Someone"} pays {names[t.to] ?? "someone"}
                      {(t.from === meId || t.to === meId) && <YouTag />}
                    </span>
                    {face(t.to)}
                  </span>
                  <span className="flex-1 font-display text-lg font-semibold">{formatMoney(t.cents, currency)}</span>
                  {canMarkPaid(t, meId, planner) && (
                    <Button type="button" variant="outline" size="sm" className="h-11 rounded-full px-4" onClick={() => setPaying(t)}>
                      Mark paid
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {transfers.length > 0 && (
            <a
              href={whatsappUrl(settleUpMessage(tripName, transfers, names, currency))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-terracotta-deep underline-offset-4 hover:underline"
            >
              <Send className="size-4" aria-hidden /> Share in WhatsApp
            </a>
          )}
        </div>
      )}

      {/* Ledger */}
      {rows.length === 0 ? (
        <p className="rounded-[14px] border-2 border-line bg-surface p-4 text-sm text-muted-foreground">
          No costs yet. Add the cabin, gas or groceries, and Hangtime works out who owes who.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((r) =>
            r.kind === "expense" ? (
              <li key={r.id}>
                <ExpenseTicket expense={r.expense} currency={currency} meId={meId} names={names} onOpen={() => setTarget(r.expense)} />
              </li>
            ) : (
              <li key={r.id} className="flex items-center gap-3 px-1 py-1 text-sm">
                <CheckCircle2 className="size-5 shrink-0 text-palm" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">
                    {names[r.payment.from] ?? "Someone"} paid {names[r.payment.to] ?? "someone"} back {formatMoney(r.payment.cents, currency)}
                  </span>
                  <span className="ml-2 text-muted-foreground">{fmtDateKey(r.day, "MMM d")}</span>
                </span>
                {(planner || r.payment.createdBy === meId) && (
                  <Button type="button" variant="ghost" size="sm" className="h-11 rounded-full px-3 text-muted-foreground" onClick={() => setRemoving(r.payment)}>
                    Delete
                  </Button>
                )}
              </li>
            ),
          )}
        </ul>
      )}

      <ExpenseSheet
        target={target}
        readOnly={target !== null && target !== "new" && (archived || !canEditExpense(target, meId, planner))}
        onClose={() => setTarget(null)}
        tripId={tripId}
        currency={currency}
        members={members}
        goingIds={goingIds}
        meId={meId}
        trip={trip}
        today={today}
      />
      <PaymentSheet transfer={paying} names={names} currency={currency} tripId={tripId} onClose={() => setPaying(null)} />
      <RemovePayment payment={removing} names={names} currency={currency} tripId={tripId} onClose={() => setRemoving(null)} />
    </section>
  );
}

/** A small "You" tag on settle-up rows that involve the viewer. */
function YouTag() {
  return <span className="ml-1.5 rounded-full bg-ink px-1.5 py-0.5 align-middle text-[0.6875rem] font-bold uppercase tracking-wide text-sun">You</span>;
}

/** One expense as a ticket: a stub with the day, a tear line, then what it was and what the viewer owes. */
function ExpenseTicket({ expense, currency, meId, names, onOpen }: { expense: Expense; currency: string; meId: string; names: Record<string, string>; onOpen: () => void }) {
  const share = yourShare(expense, meId);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full overflow-hidden rounded-[14px] border-2 border-ink bg-surface text-left text-ink shadow-[0_3px_0_var(--line)] transition-transform active:translate-y-px motion-reduce:transition-none"
    >
      <span className="flex w-[62px] shrink-0 flex-col items-center justify-center bg-sun leading-none text-ink">
        <span className="font-display text-xs font-semibold uppercase tracking-[0.12em]">{fmtDateKey(expense.spentOn, "EEE")}</span>
        <span className="mt-0.5 font-display text-[1.625rem] font-bold">{fmtDateKey(expense.spentOn, "d")}</span>
      </span>
      <span aria-hidden className="my-1.5 w-0 border-l-2 border-dashed border-ink" />
      <span className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3">
        <span className="min-w-0 flex-1 space-y-1">
          <span className="line-clamp-2 break-words font-display text-lg font-semibold leading-tight">{expense.description}</span>
          <span className="block text-[0.8125rem] font-semibold text-muted-foreground">
            {names[expense.paidBy] ?? "Someone"} paid {formatMoney(expense.amountCents, currency)} · split {expense.shares.length} {expense.shares.length === 1 ? "way" : "ways"}
          </span>
        </span>
        <span className="shrink-0 text-right text-[0.8125rem] font-bold">{share === null ? <span className="text-muted-foreground">Not in this one</span> : <>Your share {formatMoney(share, currency)}</>}</span>
      </span>
    </button>
  );
}

function CurrencyPicker({ tripId, currency, onDone }: { tripId: string; currency: string; onDone: () => void }) {
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex items-center gap-2">
      <label className="sr-only" htmlFor="cost-currency">
        Currency
      </label>
      <select
        id="cost-currency"
        defaultValue={currency}
        disabled={pending}
        onChange={(e) =>
          start(async () => {
            const res = await setCurrency(tripId, e.target.value);
            if (!res.ok) toast.error(res.error);
            onDone();
          })
        }
        className="h-11 rounded-xl border-2 border-line bg-surface px-2.5 text-sm font-semibold text-ink outline-none focus-visible:border-cypress"
      >
        {CURRENCIES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    </span>
  );
}

function RemovePayment({ payment, names, currency, tripId, onClose }: { payment: Payment | null; names: Record<string, string>; currency: string; tripId: string; onClose: () => void }) {
  const [pending, start] = useTransition();
  return (
    <AlertDialog open={payment !== null} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this payment?</AlertDialogTitle>
          <AlertDialogDescription>
            {payment && `${names[payment.from] ?? "Someone"} paid ${names[payment.to] ?? "someone"} back ${formatMoney(payment.cents, currency)}. `}
            Deleting it puts that amount back on the settle-up list.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={() =>
              payment &&
              start(async () => {
                const res = await undoPayment(tripId, payment.id);
                if (!res.ok) toast.error(res.error);
                onClose();
              })
            }
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
