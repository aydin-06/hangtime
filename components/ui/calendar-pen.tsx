import { cn } from "@/lib/utils";

/** A calendar with a pen, in lucide's style (the installed lucide-react has no CalendarPen). */
export function CalendarPen({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
    >
      <path d="M8 2v4" />
      <path d="M16 2v4" />
      <path d="M21 12.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6.5" />
      <path d="M3 10h18" />
      <path d="M14.5 21.5l.7-3L20 13.7a1.7 1.7 0 0 1 2.4 2.4L17.6 21z" />
    </svg>
  );
}
