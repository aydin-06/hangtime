"use client";

import Link from "next/link";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { WhatsAppShare } from "./WhatsAppShare";

/** Shown right after a plan is created: nudges the creator to send it to the group chat. */
export function PlanSuccessSheet({
  open,
  onClose,
  planId,
  message,
}: {
  open: boolean;
  onClose: () => void;
  planId: string;
  message: string;
}) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="bottom"
        className="max-h-[90dvh] overflow-y-auto rounded-t-3xl border-line bg-surface lg:inset-y-0 lg:right-0 lg:left-auto lg:h-full lg:max-h-none lg:w-[28rem] lg:max-w-md lg:rounded-none lg:border-l"
      >
        <SheetHeader>
          <SheetTitle className="text-2xl">Plan posted</SheetTitle>
          <SheetDescription>
            Now send it to the group chat so everyone can RSVP.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-3 px-4 pb-6">
          <WhatsAppShare message={message} />
          <Button asChild variant="ghost" className="w-full">
            <Link href={`/plans/${planId}`} onClick={onClose}>
              View plan
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
