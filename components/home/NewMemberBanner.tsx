"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Paintbrush, X } from "lucide-react";

const KEY = "hangtime:banner-dismissed";
const EVENT = "hangtime:banner";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

function readDismissed() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** One-time nudge for members who haven't painted any busy blocks yet. */
export function NewMemberBanner() {
  // The server renders it hidden; the browser decides after hydration.
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => true);
  const [hidden, setHidden] = useState(false);

  if (dismissed || hidden) return null;

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(KEY, "1");
      window.dispatchEvent(new Event(EVENT));
    } catch {
      /* private mode: just hide it for this visit */
    }
  }

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-sun/25 p-4">
      <Paintbrush className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Add your busy times</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Import your calendar or paint your week, so the group can tell when you&apos;re free.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">Google&apos;s link is easiest to copy on a computer.</p>
        <Link
          href="/schedule/me"
          onClick={dismiss}
          className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-cypress underline-offset-4 hover:underline"
        >
          Set up my schedule
        </Link>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-sun/40"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
