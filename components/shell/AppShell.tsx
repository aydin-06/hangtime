"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, CircleCheck, Home, MapPin, MessageSquare } from "lucide-react";
import { MemberAvatar } from "./MemberAvatar";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/schedule", label: "Schedule", icon: Calendar },
  { href: "/map", label: "Map", icon: MapPin },
  { href: "/plans", label: "Plans", icon: CircleCheck },
  { href: "/ask", label: "Ask", icon: MessageSquare },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function AppShell({
  appName,
  me,
  children,
}: {
  appName: string;
  me: { name: string; color: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const fullBleed = pathname === "/map";
  // Plan detail leads with a map banner, so it has no header bar of its own.
  const hideHeader = /^\/plans\/[^/]+$/.test(pathname) && pathname !== "/plans/new";

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-paper px-4 py-6 lg:flex">
        <Link href="/" className="px-3 font-display text-2xl text-cypress">
          {appName}
        </Link>
        <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
          {TABS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-full px-4 text-[0.95rem] font-semibold transition-colors duration-150",
                  active ? "bg-cypress text-white" : "text-ink hover:bg-sand",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Header: wordmark left, avatar right */}
      <header
        className={cn(
          "z-20 items-center justify-between px-5 pb-2 pt-4 lg:justify-end lg:px-8",
          hideHeader ? "hidden lg:flex" : "flex",
          fullBleed ? "h-16" : "",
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
          <MemberAvatar name={me.name} color={me.color} size={40} />
        </Link>
      </header>

      <main
        className={cn(
          fullBleed
            ? "h-[calc(100dvh-4rem-4.5rem)] lg:h-[calc(100dvh-4rem)]"
            : "mx-auto w-full max-w-5xl px-5 pb-32 pt-2 lg:px-8 lg:pb-12 lg:pt-4",
          hideHeader && "max-lg:pt-0",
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
          {TABS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 flex-col items-center justify-center gap-1 text-[0.6875rem] transition-colors duration-150",
                    active ? "font-semibold text-cypress" : "font-medium text-muted-foreground",
                  )}
                >
                  <Icon className="size-[22px]" aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
