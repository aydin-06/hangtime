"use client";

import { useState, useTransition } from "react";
import { Check, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { deleteExpense, saveExpense } from "@/lib/actions/trip-costs";
import { centsToInput, currencySymbol, formatMoney, parseAmount } from "@/lib/money";
import { defaultSpentOn, splitGroups, splitSummary, type Expense } from "@/lib/trips/costs";
import { fmtDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export type CostMember = { id: string; name: string; color: string; avatarUrl: string | null };

const SHEET =
  "max-h-[92dvh] overflow-y-auto rounded-t-3xl border-line bg-paper lg:top-6 lg:data-[side=bottom]:bottom-auto lg:mx-auto lg:w-[calc(100%-3rem)] lg:max-w-md lg:rounded-3xl lg:border";
const SELECT =
  "h-12 w-full rounded-xl border-2 border-line bg-surface px-3.5 text-base outline-none focus-visible:border-cypress focus-visible:ring-0 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cypress";

type Props = {
  /** null: closed. "new": adding. An expense: editing it, or just reading it when `readOnly`. */
  target: Expense | "new" | null;
  readOnly: boolean;
  onClose: () => void;
  tripId: string;
  currency: string;
  members: CostMember[];
  goingIds: string[];
  meId: string;
  trip: { start_date: string; end_date: string };
  today: string;
};

/** Add, edit or read one expense. A bottom sheet on phones, a dialog on desktop. */
export function ExpenseSheet(props: Props) {
  const { target, readOnly, onClose } = props;
  return (
    <Sheet open={target !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className={SHEET}>
        {target !== null &&
          (readOnly && target !== "new" ? (
            <ExpenseView expense={target} {...props} />
          ) : (
            <ExpenseForm key={target === "new" ? "new" : target.id} expense={target === "new" ? null : target} {...props} />
          ))}
      </SheetContent>
    </Sheet>
  );
}

function ExpenseForm({ expense, tripId, currency, members, goingIds, meId, trip, today, onClose }: Props & { expense: Expense | null }) {
  const going = new Set(goingIds);
  const startSplit = expense ? expense.shares.map((s) => s.userId) : members.filter((m) => going.has(m.id)).map((m) => m.id);
  const { main, others } = splitGroups(members, going, expense ? startSplit : []);

  const [description, setDescription] = useState(expense?.description ?? "");
  const [amountText, setAmountText] = useState(expense ? centsToInput(expense.amountCents) : "");
  const [amountTouched, setAmountTouched] = useState(false);
  const [paidBy, setPaidBy] = useState(expense?.paidBy ?? meId);
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? defaultSpentOn(trip, today));
  const [selected, setSelected] = useState<Set<string>>(new Set(startSplit.length ? startSplit : [meId]));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const cents = parseAmount(amountText);
  const amountError = amountTouched && cents === null ? "Enter an amount like 42.50, up to 100,000." : null;
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const everyoneGoing = () => setSelected(new Set(going.size ? goingIds : [meId]));
  const justMe = () => setSelected(new Set([meId]));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAmountTouched(true);
    if (!description.trim()) return setError("Say what it was for.");
    if (cents === null) return;
    if (selected.size === 0) return setError("Pick at least one person to split it between.");
    start(async () => {
      const res = await saveExpense(tripId, {
        expenseId: expense?.id ?? null,
        description: description.trim(),
        amountCents: cents,
        paidBy,
        spentOn,
        split: members.filter((m) => selected.has(m.id)).map((m) => m.id),
      });
      if (!res.ok) return setError(res.error);
      toast.success("Saved");
      onClose();
    });
  }

  function remove() {
    if (!expense) return;
    start(async () => {
      const res = await deleteExpense(tripId, expense.id);
      if (!res.ok) {
        setConfirmDelete(false);
        return setError(res.error);
      }
      toast.success("Deleted");
      onClose();
    });
  }

  const person = (m: CostMember) => (
    <label
      key={m.id}
      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-2 border-line bg-surface px-3 py-1.5 transition-colors has-[:checked]:border-cypress has-[:checked]:bg-[#E7F4F1] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-cypress"
    >
      <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggle(m.id)} className="peer sr-only" />
      <MemberAvatar name={m.name} color={m.color} size={28} src={m.avatarUrl} />
      <span className="min-w-0 flex-1 truncate font-semibold">{m.name}</span>
      <span aria-hidden className="flex size-5 items-center justify-center rounded-md border-2 border-line bg-surface peer-checked:border-cypress peer-checked:bg-cypress peer-checked:text-white">
        {selected.has(m.id) && <Check className="size-3.5" />}
      </span>
    </label>
  );

  return (
    <form onSubmit={submit} className="space-y-4 px-4 pb-6" noValidate>
      <SheetHeader className="px-0">
        <SheetTitle className="font-display text-2xl">{expense ? "Edit expense" : "Add expense"}</SheetTitle>
        <SheetDescription className="sr-only">Say what it was for, how much, who paid and who it is split between.</SheetDescription>
      </SheetHeader>

      <div className="space-y-1.5">
        <Label htmlFor="cost-what">What was it for?</Label>
        <Input
          id="cost-what"
          value={description}
          maxLength={80}
          placeholder="Cabin, groceries, gas"
          onChange={(e) => setDescription(e.target.value)}
          className="h-12 rounded-xl bg-surface"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="cost-amount">Amount</Label>
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-muted-foreground">
            {currencySymbol(currency)}
          </span>
          <Input
            id="cost-amount"
            inputMode="decimal"
            autoComplete="off"
            value={amountText}
            placeholder="0.00"
            aria-invalid={!!amountError}
            aria-describedby={amountError ? "cost-amount-error" : undefined}
            onChange={(e) => setAmountText(e.target.value)}
            onBlur={() => setAmountTouched(true)}
            className="h-12 rounded-xl bg-surface pl-9"
          />
        </div>
        {amountError && (
          <p id="cost-amount-error" role="alert" className="text-sm text-danger">
            {amountError}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="cost-paid-by">Paid by</Label>
          <select id="cost-paid-by" value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className={SELECT}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.id === meId ? " (you)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cost-date">Date</Label>
          <Input id="cost-date" type="date" value={spentOn} onChange={(e) => setSpentOn(e.target.value)} className="h-12 rounded-xl bg-surface" />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Split between</legend>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" className="h-9 rounded-full px-3.5" onClick={everyoneGoing}>
            Everyone going
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-9 rounded-full px-3.5" onClick={justMe}>
            Just me
          </Button>
        </div>
        <div className="space-y-1.5">{main.map(person)}</div>
        {others.length > 0 && (
          <details className="group rounded-xl">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-cypress">Add someone who isn&apos;t going</summary>
            <div className="space-y-1.5 pt-1">{others.map(person)}</div>
          </details>
        )}
        <p aria-live="polite" className={cn("text-sm", cents !== null && selected.size > 0 ? "font-semibold text-ink" : "text-muted-foreground")}>
          {cents !== null ? splitSummary(cents, selected.size, currency) : selected.size === 0 ? "Pick at least one person" : `${selected.size} ${selected.size === 1 ? "person" : "people"}`}
        </p>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="h-12 w-full rounded-full text-base" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
      {expense && (
        <Button type="button" variant="ghost" className="h-11 w-full text-danger" disabled={pending} onClick={() => setConfirmDelete(true)}>
          <Trash2 aria-hidden /> Delete
        </Button>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this expense?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{expense?.description}&rdquo; will be removed and everyone&apos;s balance will update.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

/** For people who may not edit it: who paid, and who it is split between with each share. */
function ExpenseView({ expense, currency, members }: Props & { expense: Expense }) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const payer = byId.get(expense.paidBy);
  return (
    <div className="space-y-4 px-4 pb-6">
      <SheetHeader className="px-0">
        <SheetTitle className="font-display text-2xl">{expense.description}</SheetTitle>
        <SheetDescription>
          {payer?.name ?? "Someone"} paid {formatMoney(expense.amountCents, currency)} · {fmtDateKey(expense.spentOn, "EEE, MMM d")}
        </SheetDescription>
      </SheetHeader>
      <p className="text-sm font-semibold">Split between {expense.shares.length}</p>
      <ul className="space-y-1.5">
        {expense.shares.map((s) => {
          const m = byId.get(s.userId);
          return (
            <li key={s.userId} className="flex min-h-11 items-center gap-3 rounded-xl border-2 border-line bg-surface px-3 py-1.5">
              <MemberAvatar name={m?.name ?? "?"} color={m?.color ?? "#999999"} size={28} src={m?.avatarUrl} />
              <span className="min-w-0 flex-1 truncate font-semibold">{m?.name ?? "Someone"}</span>
              <span className="font-semibold">{formatMoney(s.shareCents, currency)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
