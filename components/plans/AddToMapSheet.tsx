"use client";

import { useState } from "react";
import { PickMapClient } from "@/components/map/MapLoader";
import { PlaceForm } from "@/components/map/PlaceForm";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Place } from "@/lib/types";

/**
 * "Add to map" from the plan form: the existing add-place flow in a sheet (full screen on phones, a large
 * dialog on desktop). Step 1 is the pick map with the place search already run for the typed text; step 2 is
 * the add-place form with the name filled in. It never navigates away, so nothing in the plan form is lost.
 * Saving hands the new place back; cancelling leaves the typed text chosen.
 */
export function AddToMapSheet({
  text,
  map,
  onAdded,
  onCancel,
}: {
  /** The typed text to add; the sheet is open while this is not null. */
  text: string | null;
  map: { center: { lat: number; lng: number }; zoom: number };
  onAdded: (place: Place) => void;
  onCancel: () => void;
}) {
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const open = text !== null;

  function cancel() {
    setPicked(null);
    onCancel();
  }

  return (
    <>
      <Sheet open={open && !picked} onOpenChange={(o) => !o && cancel()}>
        <SheetContent
          side="bottom"
          className="flex flex-col data-[side=bottom]:h-dvh rounded-none border-line bg-surface lg:top-6 lg:data-[side=bottom]:bottom-6 lg:data-[side=bottom]:h-auto lg:mx-auto lg:w-[calc(100%-3rem)] lg:max-w-3xl lg:rounded-3xl lg:border"
        >
          <SheetHeader>
            <SheetTitle className="text-2xl">Add “{text}” to the map</SheetTitle>
            <SheetDescription>Pan the map so the crosshair is over the spot, then use it. You can skip this and keep the text as the location.</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 px-4 pb-4">
            {open && (
              <PickMapClient
                center={map.center}
                zoom={map.zoom}
                searchText={text ?? undefined}
                hint="Use the spot under the crosshair."
                onConfirm={setPicked}
                onCancel={cancel}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>

      <PlaceForm
        open={open && !!picked}
        onOpenChange={(o) => !o && cancel()}
        place={null}
        location={picked}
        suggestedName={text ?? ""}
        onSaved={(p) => {
          setPicked(null);
          onAdded(p);
        }}
        onDeleted={() => {}}
      />
    </>
  );
}
