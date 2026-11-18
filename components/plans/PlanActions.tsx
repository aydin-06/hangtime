"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, Pencil } from "lucide-react";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { PlanForm, type PlanFormInitial } from "./PlanForm";
import { cancelPlan } from "@/lib/actions/plans";
import type { SerializedAvailability } from "@/lib/availability-serial";
import type { Home, Place } from "@/lib/types";
import { cn } from "@/lib/utils";
import { RIGHT_PANEL_FROM_LG } from "@/lib/sheet-classes";

/** Edit and Cancel, shown to the plan's creator and to admins. */
export function PlanActions({
  planId,
  title,
  initial,
  places,
  homes,
  availability,
  members,
  meId,
  trips,
  map,
  cancelled,
}: {
  planId: string;
  title: string;
  initial: PlanFormInitial;
  places: Place[];
  homes: Home[];
  availability: SerializedAvailability;
  members: { id: string; name: string; color: string }[];
  meId: string;
  trips: { id: string; name: string }[];
  map: { center: { lat: number; lng: number }; zoom: number };
  cancelled: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();

  function doCancel() {
    startTransition(async () => {
      const res = await cancelPlan(planId);
      setConfirm(false);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Plan cancelled");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" onClick={() => setEditing(true)}>
        <Pencil /> Edit
      </Button>
      {!cancelled && (
        <Button type="button" variant="outline" className="text-danger" onClick={() => setConfirm(true)}>
          <Ban /> Cancel plan
        </Button>
      )}

      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetContent
          side="bottom"
          className={cn("max-h-[94dvh] overflow-y-auto rounded-t-3xl border-line bg-surface", RIGHT_PANEL_FROM_LG, "lg:w-[32rem] lg:max-w-lg")}
        >
          <SheetHeader>
            <SheetTitle className="text-2xl">Edit plan</SheetTitle>
            <SheetDescription>Changes show up for everyone straight away.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-8">
            <PlanForm
              mode={{ kind: "edit", planId }}
              initial={initial}
              places={places}
              homes={homes}
              availability={availability}
              members={members}
              meId={meId}
              trips={trips}
              map={map}
              onDone={() => setEditing(false)}
            />
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel &ldquo;{title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              It stays visible with a line through it for 24 hours, then moves to Past. Tell the
              group chat too.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={doCancel} disabled={pending}>
              Cancel plan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
