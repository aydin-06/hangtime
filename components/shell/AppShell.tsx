"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Calendar, ChevronDown, Home, Lightbulb, Mountain, User } from "lucide-react";
import { MemberAvatar } from "./MemberAvatar";
import { TripsList } from "./TripsMenu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SCHEDULER_NAME } from "@/lib/names";
import type { TripsMenuData } from "@/lib/data";
import { cn } from "@/lib/utils";

const SCHEDULER_LINKS = [
  { href: "/scheduler", label: "Overview" },
  { href: "/plans", label: "Plans" },
  { href: "/schedule", label: "Schedule" },
  { href: "/map", label: "Map" },
  { href: "/ask", label: "Ask" },
] as const;

/** Exact match or a sub-path. Plain startsWith would make "/schedule" match "/scheduler". */
const within = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

const isSchedulerPath = (p: string) => SCHEDULER_LINKS.some((l) => within(p, l.href));
const isHomePath = (p: string) => p === "/" || within(p, "/posts") || within(p, "/wall");

/** The Scheduler's links, shared by the desktop dropdown and the phone sheet. */
function SchedulerLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {SCHEDULER_LINKS.map((l) => {
        const active = within(pathname, l.href);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-xl px-3 text-[0.9375rem] font-semibold transition-colors duration-150 lg:rounded-full lg:px-4 lg:text-sm lg:font-medium",
                active ? "bg-sand text-ink" : "text-muted-foreground hover:bg-sand hover:text-ink",
              )}
            >
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** A small terracotta dot for admins when suggestions are waiting. */
function NewDot({ count, className }: { count: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`${count} new ${count === 1 ? "suggestion" : "suggestions"}`}
      className={cn("size-2.5 rounded-full bg-terracotta-deep ring-2 ring-surface", className)}
    />
  );
}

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
  /** Admins only: how many suggestions are still New. Shows a terracotta dot on "You". */
  newSuggestions?: number;
  trips: TripsMenuData;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [tripsOpen, setTripsOpen] = useState(false); // phone bottom sheet
  const [sidebarTrips, setSidebarTrips] = useState<boolean | null>(null); // desktop, null = automatic
  const [schedOpen, setSchedOpen] = useState(false); // phone bottom sheet
  const [sidebarSched, setSidebarSched] = useState<boolean | null>(null); // desktop, null = automatic

  const onScheduler = isSchedulerPath(pathname);
  const onTrips = within(pathname, "/trips");
  const onYou = within(pathname, "/settings");
  const onSuggestions = within(pathname, "/suggestions");
  const onHome = isHomePath(pathname);
  const fullBleed = pathname === "/map";
  // Plan detail leads with a map banner, so it has no header bar or sub-nav of its own on phones.
  const bannerPage = /^\/plans\/[^/]+$/.test(pathname) && pathname !== "/plans/new";
  const showTripsInSidebar = sidebarTrips ?? onTrips;
  const showSchedInSidebar = sidebarSched ?? onScheduler;

  const itemClass = (active: boolean) =>
    cn(
      "flex min-h-11 w-full items-center gap-3 rounded-full px-4 text-[0.95rem] font-semibold transition-colors duration-150",
      active ? "bg-cypress text-white" : "text-ink hover:bg-sand",
    );

  const tabClass = (active: boolean) =>
    cn(
      "flex min-h-11 w-full flex-col items-center justify-center gap-1 text-[0.6875rem] transition-colors duration-150",
      active ? "font-semibold text-cypress" : "font-medium text-muted-foreground",
    );

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto border-r border-line bg-paper px-4 py-6 lg:flex">
        <Link href="/" className="px-3 font-display text-2xl text-cypress">
          {appName}
        </Link>
        <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
          <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={itemClass(onHome)}>
            <Home className="size-5" aria-hidden /> Home
          </Link>

          <button
            type="button"
            aria-expanded={showSchedInSidebar}
            aria-controls="sidebar-scheduler"
            onClick={() => setSidebarSched(!showSchedInSidebar)}
            className={itemClass(onScheduler)}
          >
            <Calendar className="size-5" aria-hidden /> {SCHEDULER_NAME}
            <ChevronDown
              className={cn("ml-auto size-4 transition-transform duration-150", showSchedInSidebar && "rotate-180")}
              aria-hidden
            />
          </button>
          {showSchedInSidebar && (
            <div id="sidebar-scheduler" className="ml-6 border-l border-line pl-3">
              <SchedulerLinks pathname={pathname} />
            </div>
          )}

          <button
            type="button"
            aria-expanded={showTripsInSidebar}
            aria-controls="sidebar-trips"
            onClick={() => setSidebarTrips(!showTripsInSidebar)}
            className={itemClass(onTrips)}
          >
            <Mountain className="size-5" aria-hidden /> Trips
            {trips.pending > 0 && isTripPlanner && (
              <span className="ml-auto rounded-full bg-terracotta-deep px-2 text-xs text-white" aria-label={`${trips.pending} edits to review`}>
                {trips.pending}
              </span>
            )}
            <ChevronDown
              className={cn("ml-auto size-4 transition-transform duration-150", showTripsInSidebar && "rotate-180", trips.pending > 0 && isTripPlanner && "ml-1")}
              aria-hidden
            />
          </button>
          {showTripsInSidebar && (
            <div id="sidebar-trips" className="ml-6 border-l border-line pl-3">
              <TripsList trips={trips} isTripPlanner={isTripPlanner} />
            </div>
          )}

          <Link href="/suggestions" aria-current={onSuggestions ? "page" : undefined} className={itemClass(onSuggestions)}>
            <Lightbulb className="size-5" aria-hidden /> Suggestions
          </Link>

          <Link href="/settings" aria-current={onYou ? "page" : undefined} className={cn(itemClass(onYou), "relative")}>
            <User className="size-5" aria-hidden /> You
            {newSuggestions > 0 && <NewDot count={newSuggestions} className="ml-1 self-center" />}
          </Link>
        </nav>
      </aside>

      {/* Header: wordmark left, avatar right */}
      <header
        className={cn(
          "z-20 items-center justify-between px-5 pb-2 pt-4 lg:justify-end lg:px-8",
          bannerPage ? "hidden lg:flex" : "flex",
        )}
        style={{ minHeight: "4rem" }}
      >
        <Link href="/" className="font-display text-[1.375rem] text-cypress lg:hidden">
          {appName}
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          className="flex size-11 items-center justify-center rounded-full border-2 border-white shadow-[0_1px_2px_rgba(30,42,38,.12)] transition-transform duration-150 hover:scale-105"
          style={{ background: me.color }}
        >
          <MemberAvatar name={me.name} color={me.color} size={40} src={me.avatarUrl} />
        </Link>
      </header>

      <main
        className={cn(
          fullBleed
            ? "h-[calc(100dvh-4rem-4.5rem)] lg:h-[calc(100dvh-4rem)]"
            : "mx-auto w-full max-w-5xl px-5 pb-32 pt-2 lg:px-8 lg:pb-12 lg:pt-4",
          bannerPage && "max-lg:pt-0",
        )}
      >
        {children}
      </main>

      {/* Phone tab bar */}
      <nav
        aria-label="Main"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface lg:hidden"
      >
        <ul className="mx-auto flex max-w-xl px-2 pb-3 pt-2">
          <li className="flex-1">
            <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={tabClass(onHome)}>
              <Home className="size-[22px]" aria-hidden /> Home
            </Link>
          </li>
          <li className="flex-1">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={schedOpen}
              onClick={() => setSchedOpen(true)}
              className={tabClass(onScheduler)}
            >
              <Calendar className="size-[22px]" aria-hidden /> {SCHEDULER_NAME}
            </button>
          </li>
          <li className="flex-1">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={tripsOpen}
              onClick={() => setTripsOpen(true)}
              className={cn(tabClass(onTrips), "relative")}
            >
              <Mountain className="size-[22px]" aria-hidden /> Trips
              {isTripPlanner && trips.pending > 0 && (
                <span
                  aria-label={`${trips.pending} edits to review`}
                  className="absolute right-[22%] top-0 min-w-4 rounded-full bg-terracotta-deep px-1 text-center text-[0.625rem] font-semibold leading-4 text-white"
                >
                  {trips.pending}
                </span>
              )}
            </button>
          </li>
          <li className="flex-1">
            <Link href="/suggestions" aria-current={onSuggestions ? "page" : undefined} className={tabClass(onSuggestions)}>
              <Lightbulb className="size-[22px]" aria-hidden /> Suggestions
            </Link>
          </li>
          <li className="flex-1">
            <Link href="/settings" aria-current={onYou ? "page" : undefined} className={cn(tabClass(onYou), "relative")}>
              <User className="size-[22px]" aria-hidden /> You
              {newSuggestions > 0 && <NewDot count={newSuggestions} className="absolute right-[26%] top-0.5" />}
            </Link>
          </li>
        </ul>
      </nav>

      {/* Scheduler menu on phones: a bottom sheet, like Trips */}
      <Sheet open={schedOpen} onOpenChange={setSchedOpen}>
        <SheetContent side="bottom" className="max-h-[80dvh] overflow-y-auto rounded-t-3xl border-line bg-surface lg:hidden">
          <SheetHeader>
            <SheetTitle className="text-2xl">{SCHEDULER_NAME}</SheetTitle>
            <SheetDescription>Plans, schedules and the map.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <SchedulerLinks pathname={pathname} onNavigate={() => setSchedOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      {/* Trips menu on phones: a bottom sheet */}
      <Sheet open={tripsOpen} onOpenChange={setTripsOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[80dvh] overflow-y-auto rounded-t-3xl border-line bg-surface lg:hidden"
        >
          <SheetHeader>
            <SheetTitle className="text-2xl">Trips</SheetTitle>
            <SheetDescription>Everyone is invited. Tap a trip for the plan.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <TripsList trips={trips} isTripPlanner={isTripPlanner} onNavigate={() => setTripsOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
