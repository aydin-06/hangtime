"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Calendar, ChevronDown, Home, Mountain } from "lucide-react";
import { AccountButton } from "./AccountButton";
import { CloseButton } from "./CloseButton";
import { SchedulerTabs } from "./SchedulerTabs";
import { AskInput } from "@/components/home/AskInput";
import { SCHEDULER_LINKS, isAccountPath, isBannerPage, isHomePath, isMySchedulePath, isSchedulerPath, KEY_CURRENT, KEY_PREVIOUS, nextHistory, sectionActive, showSchedulerTabs, showsAskBar, within } from "@/lib/nav";
import { SCHEDULER_NAME } from "@/lib/names";
import type { TripsMenuData } from "@/lib/data";
import { cn } from "@/lib/utils";

export function AppShell({
  appName,
  me,
  isTripPlanner,
  newSuggestions = 0,
  trips,
  children,
}: {
  appName: string;
  me: { name: string; color: string; avatarUrl?: string | null };
  isTripPlanner: boolean;
  /** Admins only: how many suggestions are still New. Shows a terracotta dot on the avatar. */
  newSuggestions?: number;
  trips: TripsMenuData;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarSched, setSidebarSched] = useState<boolean | null>(null); // desktop, null = automatic

  // Remember the last in-app page for this tab only, so the account page's close X knows where to go.
  useEffect(() => {
    try {
      const next = nextHistory(
        { current: sessionStorage.getItem(KEY_CURRENT), previous: sessionStorage.getItem(KEY_PREVIOUS) },
        pathname,
      );
      sessionStorage.setItem(KEY_CURRENT, next.current);
      if (next.previous) sessionStorage.setItem(KEY_PREVIOUS, next.previous);
    } catch {
      /* storage unavailable: the X simply goes Home */
    }
  }, [pathname]);

  const onScheduler = isSchedulerPath(pathname);
  const onTrips = within(pathname, "/trips");
  const onScrapbook = within(pathname, "/scrapbook");
  const onHome = isHomePath(pathname);
  // The header shows a close X instead of the avatar on the account pages (back, or Home) and on My schedule
  // (back, or the Plan tab).
  const closeFallback = isAccountPath(pathname) ? "/" : isMySchedulePath(pathname) ? "/schedule" : null;
  const fullBleed = pathname === "/map";
  const bannerPage = isBannerPage(pathname);
  const showTabs = showSchedulerTabs(pathname);
  const askBar = showsAskBar(pathname);
  const showSchedInSidebar = sidebarSched ?? onScheduler;
  const pending = isTripPlanner ? trips.pending : 0;

  const itemClass = (active: boolean) =>
    cn(
      "flex min-h-11 w-full items-center gap-3 rounded-full px-4 text-[0.95rem] no-underline transition-colors duration-150",
      active ? "bg-sun font-bold text-ink hover:text-ink" : "font-semibold text-[#A9C9CF] hover:bg-white/10 hover:text-white",
    );

  const tabClass = (active: boolean) =>
    cn(
      "flex min-h-11 w-full flex-col items-center justify-center gap-1 text-[0.6875rem] no-underline transition-colors duration-150",
      active ? "font-bold text-sun hover:text-sun" : "font-semibold text-[#A9C9CF] hover:text-white",
    );

  return (
    <div className="safe-top min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto bg-ink px-4 py-6 lg:flex">
        <Link href="/" className="px-3 font-display text-[1.375rem] font-bold uppercase tracking-[0.14em] text-white no-underline hover:text-white">
          {appName}
        </Link>
        <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
          <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={itemClass(onHome)}>
            <Home className="size-5" aria-hidden /> Home
          </Link>

          {/* Scheduler: the label goes to the Overview; the chevron expands or collapses its sections. */}
          <div className="relative">
            <Link
              href="/scheduler"
              aria-current={pathname === "/scheduler" ? "page" : undefined}
              className={cn(itemClass(onScheduler), "pr-12")}
            >
              <Calendar className="size-5" aria-hidden /> {SCHEDULER_NAME}
            </Link>
            <button
              type="button"
              aria-expanded={showSchedInSidebar}
              aria-controls="sidebar-scheduler"
              aria-label={`${showSchedInSidebar ? "Collapse" : "Expand"} ${SCHEDULER_NAME} sections`}
              onClick={() => setSidebarSched(!showSchedInSidebar)}
              className={cn(
                "absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full transition-colors duration-150",
                onScheduler ? "text-ink hover:bg-ink/10" : "text-[#A9C9CF] hover:bg-white/10 hover:text-white",
              )}
            >
              <ChevronDown className={cn("size-4 transition-transform duration-150", showSchedInSidebar && "rotate-180")} aria-hidden />
            </button>
          </div>
          {showSchedInSidebar && (
            <ul id="sidebar-scheduler" className="ml-6 flex flex-col gap-0.5 border-l-2 border-white/20 pl-3">
              {SCHEDULER_LINKS.map((l) => {
                const active = sectionActive(pathname, l.href);
                return (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center rounded-full px-4 text-sm no-underline transition-colors duration-150",
                        active ? "bg-white/15 font-bold text-white hover:text-white" : "font-semibold text-[#A9C9CF] hover:bg-white/10 hover:text-white",
                      )}
                    >
                      {l.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Trips: the label goes to the Trips page; on trip pages the upcoming trips are listed beneath. */}
          <Link href="/trips" aria-current={pathname === "/trips" ? "page" : undefined} className={itemClass(onTrips)}>
            <Mountain className="size-5" aria-hidden /> Trips
            {pending > 0 && (
              <span className="ml-auto rounded-full bg-terracotta-deep px-2 text-xs text-white" aria-label={`${pending} edits to review`}>
                {pending}
              </span>
            )}
          </Link>
          {onTrips && trips.upcoming.length > 0 && (
            <ul className="ml-6 flex flex-col gap-0.5 border-l-2 border-white/20 pl-3">
              {trips.upcoming.map((t) => {
                const active = pathname === `/trips/${t.slug}`;
                return (
                  <li key={t.slug}>
                    <Link
                      href={`/trips/${t.slug}`}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center justify-between gap-2 rounded-full px-4 text-sm no-underline transition-colors duration-150",
                        active ? "bg-white/15 font-bold text-white hover:text-white" : "font-semibold text-[#A9C9CF] hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <span className="truncate">{t.name}</span>
                      <span className="shrink-0 text-xs">{t.countdown}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          <Link href="/scrapbook" aria-current={pathname === "/scrapbook" ? "page" : undefined} className={itemClass(onScrapbook)}>
            <BookOpen className="size-5" aria-hidden /> Scrapbook
          </Link>
        </nav>
      </aside>

      <div className="safe-x">
        {/* Header: wordmark left, avatar (or the close X on the account pages and My schedule) right */}
        <header
          className={cn(
            "z-20 items-center justify-between px-5 pb-2 pt-4 lg:justify-end lg:px-8",
            // The Home page draws its own header on the poster; plan pages lead with a map banner on phones.
            pathname === "/" ? "hidden" : bannerPage ? "hidden lg:flex" : "flex",
          )}
          style={{ minHeight: "4rem" }}
        >
          <Link href="/" className="font-display text-[1.25rem] font-bold uppercase tracking-[0.14em] text-ink no-underline hover:text-ink lg:hidden">
            {appName}
          </Link>
          {closeFallback ? <CloseButton fallback={closeFallback} /> : <AccountButton me={me} newSuggestions={newSuggestions} />}
        </header>

        {/* Phones: the Scheduler title and its five tabs, on the five Scheduler pages only */}
        {showTabs && <SchedulerTabs pathname={pathname} />}

        <main
          className={cn(
            fullBleed
              ? // header 4rem + bottom bar 4.5rem + (phones) the Scheduler title and tabs, about 91 px
                "h-[calc(100dvh-4rem-4.5rem-5.75rem)] lg:h-[calc(100dvh-4rem)]"
              : "mx-auto w-full max-w-5xl px-5 pb-32 pt-2 lg:px-8 lg:pb-12 lg:pt-4",
            bannerPage && "max-lg:pt-0",
            askBar && "max-lg:pb-44", // room for the Ask pill above the bottom bar
          )}
        >
          {children}
        </main>
      </div>

      {/* Phone bottom bar: on the Overview the Ask pill sits right above the tabs, in the same fixed box. */}
      <div className="safe-bottom safe-x fixed inset-x-0 bottom-0 z-30 border-t-[3px] border-sun bg-ink lg:hidden">
        {askBar && (
          <div className="mx-auto max-w-xl px-4 pt-2">
            <AskInput appName={appName} />
          </div>
        )}
        {/* Phone tab bar: Home, Scheduler, Trips, Scrapbook. All plain links. */}
        <nav aria-label="Main">
          <ul className="mx-auto flex max-w-xl px-2 pb-3 pt-2">
            <li className="flex-1">
              <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={tabClass(onHome)}>
                <Home className="size-[22px]" aria-hidden /> Home
              </Link>
            </li>
            <li className="flex-1">
              <Link href="/scheduler" aria-current={pathname === "/scheduler" ? "page" : undefined} className={tabClass(onScheduler)}>
                <Calendar className="size-[22px]" aria-hidden /> {SCHEDULER_NAME}
              </Link>
            </li>
            <li className="flex-1">
              <Link href="/trips" aria-current={pathname === "/trips" ? "page" : undefined} className={cn(tabClass(onTrips), "relative")}>
                <Mountain className="size-[22px]" aria-hidden /> Trips
                {pending > 0 && (
                  <span
                    aria-label={`${pending} edits to review`}
                    className="absolute right-[22%] top-0 min-w-4 rounded-full bg-terracotta-deep px-1 text-center text-[0.625rem] font-semibold leading-4 text-white"
                  >
                    {pending}
                  </span>
                )}
              </Link>
            </li>
            <li className="flex-1">
              <Link href="/scrapbook" aria-current={pathname === "/scrapbook" ? "page" : undefined} className={tabClass(onScrapbook)}>
                <BookOpen className="size-[22px]" aria-hidden /> Scrapbook
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
