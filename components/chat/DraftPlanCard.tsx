"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlanSuccessSheet } from "@/components/plans/PlanSuccessSheet";
import { createPlan } from "@/lib/actions/plans";
import { publicEnv } from "@/lib/env";
import { toDateInput, toTimeInput } from "@/lib/time";
import { buildPlanMessage } from "@/lib/whatsapp";

export type Draft = {
  title: string;
  startsAt: string;
  endsAt: string;
  placeId: string | null;
  placeName: string | null;
  customLocation: string | null;
  description: string;
  minIn: number;
  label: string;
  freeCount: number;
  memberCount: number;
  notFreeNames: (string | undefined)[];
  tripId?: string | null;
  tripName?: string | null;
  tripSlug?: string | null;
};

/** The bot never posts by itself: the member taps "Post plan". */
export function DraftPlanCard({ draft }: { draft: Draft }) {
  const [posted, setPosted] = useState<{ id: string; message: string } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function post() {
    startTransition(async () => {
      const res = await createPlan(
        {
          title: draft.title,
          description: draft.description,
          placeId: draft.placeId,
          customLocation: draft.customLocation ?? undefined,
          startsAt: draft.startsAt,
          endsAt: draft.endsAt,
          minIn: draft.minIn,
          tripId: draft.tripId ?? null,
        },
        "bot",
      );
      if (!res.ok) return void toast.error(res.error);
      setPosted({
        id: res.data.id,
        message: buildPlanMessage({
          id: res.data.id,
          title: draft.title,
          startsAt: new Date(draft.startsAt),
          endsAt: new Date(draft.endsAt),
          where: draft.placeName ?? draft.customLocation ?? "TBD",
          inCount: 1,
          minIn: draft.minIn,
          tripName: draft.tripName ?? null,
          siteUrl: publicEnv.siteUrl,
        }),
      });
      setSheetOpen(true);
    });
  }

  const start = new Date(draft.startsAt);
  const end = new Date(draft.endsAt);
  const params = new URLSearchParams({
    title: draft.title,
    date: toDateInput(start),
    start: toTimeInput(start),
    end: toTimeInput(end),
    min: String(draft.minIn),
  });
  if (draft.placeId) params.set("place", draft.placeId);
  if (draft.customLocation) params.set("location", draft.customLocation);
  if (draft.description) params.set("description", draft.description);
  if (draft.tripSlug) params.set("trip", draft.tripSlug);

  return (
    <div className="self-stretch overflow-hidden rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] shadow-[0_1px_2px_rgba(30,42,38,.06),0_8px_24px_rgba(30,42,38,.08)]">
      <div className="bg-sun px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.06em]">Draft plan</div>
      <div className="space-y-3 px-4 pb-4 pt-3.5">
        <div className="space-y-1">
          <p className="font-display text-xl">{draft.title}</p>
          <p className="text-sm text-muted-foreground">
            {draft.label} · {draft.freeCount} of {draft.memberCount} free
          </p>
          <p className="text-sm text-muted-foreground">
            {draft.placeName ?? draft.customLocation}
            {draft.tripName && ` · for ${draft.tripName}`}
            {draft.notFreeNames.length > 0 && ` · not free: ${draft.notFreeNames.filter(Boolean).join(", ")}`}
          </p>
        </div>

        {posted ? (
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-cypress">
              <Check className="size-4" aria-hidden /> Posted
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => setSheetOpen(true)}>
              Send to WhatsApp
            </Button>
            <Link
              href={`/plans/${posted.id}`}
              className="text-sm font-semibold text-cypress underline-offset-4 hover:underline"
            >
              View plan
            </Link>
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={post}
              disabled={pending}
              className="flex h-11 flex-1 items-center justify-center rounded-full bg-terracotta-deep text-[0.95rem] font-semibold text-white transition-all duration-150 hover:bg-terracotta-deep/90 active:scale-[0.98] disabled:opacity-60"
            >
              {pending ? "Posting…" : "Post plan"}
            </button>
            <Link
              href={`/plans/new?${params.toString()}`}
              className="flex h-11 flex-1 items-center justify-center rounded-full border border-line bg-paper text-[0.95rem] font-semibold text-ink no-underline transition-colors duration-150 hover:bg-sand"
            >
              Edit first
            </Link>
          </div>
        )}
      </div>

      {posted && (
        <PlanSuccessSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          planId={posted.id}
          message={posted.message}
        />
      )}
    </div>
  );
}
