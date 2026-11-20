import Link from "next/link";
import { SCHEDULER_NAME } from "@/lib/names";
import { SCHEDULER_LINKS, sectionActive } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * Phones only: the "Scheduler" title and a full-width row of its four sections (Overview, Plan, Map, Ask). It is part of the page, so it scrolls away with it. Desktop uses the sidebar instead.
 */
export function SchedulerTabs({ pathname }: { pathname: string }) {
  return (
    <div className="lg:hidden">
      <p className="px-5 pt-1 font-display text-[28px] font-semibold leading-[34px]">{SCHEDULER_NAME}</p>
      <nav aria-label={`${SCHEDULER_NAME} sections`} className="mt-1.5 flex border-b-2 border-line px-2">
        {SCHEDULER_LINKS.map((l) => {
          const active = sectionActive(pathname, l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "-mb-px flex h-[46px] flex-1 items-center justify-center border-b-[3px] text-sm font-semibold no-underline transition-colors duration-150",
                active ? "border-terracotta font-bold text-ink" : "border-transparent text-muted-foreground hover:text-ink",
              )}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
