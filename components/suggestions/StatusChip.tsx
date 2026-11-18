import { STATUS_LABEL } from "@/lib/suggestions";
import type { SuggestionStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const TONE: Record<SuggestionStatus, string> = {
  new: "bg-terracotta-deep text-white",
  planned: "bg-cypress text-white",
  done: "bg-sand text-ink ring-1 ring-line",
  resolved: "bg-sand text-ink ring-1 ring-line",
  declined: "bg-sand text-muted-foreground ring-1 ring-line",
};

/** The status as a small chip. "declined" reads "Not now". New is hidden once `seen`. */
export function StatusChip({ status, seen = false, className }: { status: SuggestionStatus; seen?: boolean; className?: string }) {
  // A New suggestion an admin has already opened shows no tag.
  if (status === "new" && seen) return null;
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", TONE[status], className)}>
      {STATUS_LABEL[status]}
    </span>
  );
}
