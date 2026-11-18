"use client";

import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { KEY_PREVIOUS, closeTarget } from "@/lib/nav";

/**
 * The round close X in the header's top-right corner (accessible name "Close"). It goes back to the previous
 * page inside Hangtime, using the session-only record of the last in-app page; with none (a link or a fresh
 * tab) it goes to `fallback`. Used on the account pages (fallback Home) and My schedule (fallback the Plan tab).
 */
export function CloseButton({ fallback }: { fallback: string }) {
  const router = useRouter();

  function close() {
    let previous: string | null = null;
    try {
      previous = sessionStorage.getItem(KEY_PREVIOUS);
    } catch {
      /* private mode: treat as no earlier page */
    }
    if (closeTarget(previous) === "back") router.back();
    else router.push(fallback);
  }

  return (
    <button
      type="button"
      aria-label="Close"
      onClick={close}
      className="flex size-11 items-center justify-center rounded-full bg-sand text-ink transition-colors duration-150 hover:bg-sand/70"
    >
      <X className="size-5" aria-hidden />
    </button>
  );
}
