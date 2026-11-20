"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { markPaid, undoPayment } from "@/lib/actions/trip-costs";
import { centsToInput, currencySymbol, formatMoney, parseAmount } from "@/lib/money";
import type { Transfer } from "@/lib/trips/settle";

const SHEET =
  "max-h-[92dvh] overflow-y-auto rounded-t-3xl border-line bg-paper lg:top-6 lg:data-[side=bottom]:bottom-auto lg:mx-auto lg:w-[calc(100%-3rem)] lg:max-w-md lg:rounded-3xl lg:border";

/**
 * "Did Jo pay Max?" with the amount prefilled and editable (for paying part of it). Saving records the
 * payment and shows a toast with Undo for 10 seconds.
 */
export function PaymentSheet({
  transfer,
  names,
  currency,
  tripId,
  onClose,
}: {
  transfer: Transfer | null;
  names: Record<string, string>;
  currency: string;
  tripId: string;
  onClose: () => void;
}) {
  return (
    <Sheet open={transfer !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className={SHEET}>
        {transfer && <PaymentForm key={`${transfer.from}-${transfer.to}-${transfer.cents}`} transfer={transfer} names={names} currency={currency} tripId={tripId} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function PaymentForm({ transfer, names, currency, tripId, onClose }: { transfer: Transfer; names: Record<string, string>; currency: string; tripId: string; onClose: () => void }) {
  const from = names[transfer.from] ?? "Someone";
  const to = names[transfer.to] ?? "someone";
  const [text, setText] = useState(centsToInput(transfer.cents));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cents = parseAmount(text);
  const tooMuch = cents !== null && cents > transfer.cents;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (cents === null) return setError("Enter an amount like 42.50.");
    if (tooMuch) return setError(`That's more than ${from} owes ${to}: ${formatMoney(transfer.cents, currency)}.`);
    start(async () => {
      const res = await markPaid(tripId, transfer.from, transfer.to, cents);
      if (!res.ok) return setError(res.error);
      const paymentId = res.data.id;
      onClose();
      toast("Marked paid", {
        duration: 10_000,
        action: {
          label: "Undo",
          onClick: async () => {
            const undone = await undoPayment(tripId, paymentId);
            if (!undone.ok) toast.error(undone.error);
          },
        },
      });
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4 px-4 pb-6" noValidate>
      <SheetHeader className="px-0">
        <SheetTitle className="font-display text-2xl">
          Did {from} pay {to}?
        </SheetTitle>
        <SheetDescription>Change the amount if it was only part of it.</SheetDescription>
      </SheetHeader>
      <div className="space-y-1.5">
        <Label htmlFor="pay-amount">Amount</Label>
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-muted-foreground">
            {currencySymbol(currency)}
          </span>
          <Input id="pay-amount" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} className="h-12 rounded-xl bg-surface pl-9" />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="h-12 w-full rounded-full text-base" disabled={pending}>
        {pending ? "Saving…" : "Yes, mark it paid"}
      </Button>
    </form>
  );
}
