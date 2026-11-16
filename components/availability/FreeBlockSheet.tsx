"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { blockRange, planSomethingTimes, type FreeBlock } from "@/lib/group-blocks";
import { fmtDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import { RIGHT_PANEL_FROM_LG } from "@/lib/sheet-classes";

type Person = { id: string; name: string; color: string; avatarUrl?: string | null };

function PeopleList({
  title,
  empty,
  rows,
  people,
}: {
  title: string;
  empty: string;
  rows: { id: string; note: string | null }[];
  people: Map<string, Person>;
}) {
  return (
    <section>
      <h3 className="mb-2 font-sans text-sm font-semibold text-muted-foreground">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const m = people.get(r.id);
            if (!m) return null;
            return (
              <li key={r.id} className="flex items-center gap-3">
                <MemberAvatar name={m.name} color={m.color} size={32} src={m.avatarUrl} />
                <span className="font-medium">{m.name}</span>
                {r.note && <span className="truncate text-sm text-muted-foreground">· {r.note}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** The detail sheet for a free block: who is free, who is busy and why, and "Plan something here". */
export function FreeBlockSheet({
  block,
  total,
  people,
  now,
  onClose,
}: {
  block: FreeBlock | null;
  total: number; // how many people are included
  people: Map<string, Person>;
  now: Date;
  onClose: () => void;
}) {
  const t = block ? planSomethingTimes(block, now) : null;
  return (
    <Sheet open={!!block} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="bottom"
        className={cn("max-h-[85dvh] overflow-y-auto rounded-t-3xl border-line bg-surface", RIGHT_PANEL_FROM_LG, "lg:w-[26rem] lg:max-w-md")}
      >
        {block && t && (
          <>
            <SheetHeader>
              <SheetTitle className="text-2xl">
                {fmtDateKey(block.dateKey, "EEE")} {blockRange(block)} · {block.freeIds.length} of {total} free
              </SheetTitle>
              <SheetDescription>{fmtDateKey(block.dateKey, "EEEE, MMMM d")}</SheetDescription>
            </SheetHeader>
            <div className="space-y-5 px-4 pb-6">
              <PeopleList
                title={`Free (${block.freeIds.length})`}
                empty="Nobody is free in this block."
                rows={block.freeIds.map((id) => ({ id, note: null }))}
                people={people}
              />
              <PeopleList
                title={`Busy (${block.busy.length})`}
                empty="Nobody is busy."
                rows={block.busy.map((b) => ({ id: b.userId, note: b.label ?? (b.reason === "plan" ? "A plan" : null) }))}
                people={people}
              />
              <Button asChild className="w-full" size="lg">
                <Link href={`/plans/new?date=${t.date}&start=${t.start}&end=${t.end}`}>Plan something here</Link>
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
