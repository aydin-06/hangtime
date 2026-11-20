import { wavePath } from "@/lib/poster";
import { cn } from "@/lib/utils";

/**
 * A 96 px strip of the poster (sky, a low sun, two wave bands) behind a page title. The title is white with a navy
 * drop shadow; `action` (a button) sits on the right. Edge to edge on phones, a rounded card on desktop.
 */
export function PosterStrip({ title, action, className }: { title: string; action?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("relative -mx-5 -mt-2 flex h-24 items-start justify-between overflow-hidden bg-[#FFB25B] px-4 pt-3.5 lg:mx-0 lg:mt-0 lg:rounded-[14px] lg:border-2 lg:border-ink lg:px-6", className)}>
      <svg viewBox="0 0 1000 96" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
        <rect width="1000" height="96" fill="#FFB25B" />
        <rect width="1000" height="30" fill="#FF8A5B" />
        <circle cx="910" cy="70" r="30" fill="#FFC93C" />
        <path d={wavePath(1000, 96, 62, 12, 97.5)} fill="#0C7C8D" />
        <path d={wavePath(1000, 96, 78, 10, 97.5)} fill="#0E3B4A" />
      </svg>
      <h1 className="relative z-10 font-display text-[2rem] font-semibold leading-tight text-white [text-shadow:0_2px_0_rgba(14,59,74,.45)]">{title}</h1>
      {action && <div className="relative z-10">{action}</div>}
    </header>
  );
}
