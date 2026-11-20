"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { INSTALLED_KEY } from "@/lib/install";

/** The browser's install prompt (Chrome and Edge on Android and desktop). Not in the standard lib types yet. */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export const INSTALL_STATE_EVENT = "hangtime:install-state";

/** Tell the card (and any other listener) that something it reads from localStorage changed. */
export function notifyInstallState() {
  window.dispatchEvent(new Event(INSTALL_STATE_EVENT));
}

/**
 * Listens for `beforeinstallprompt`, keeps the event (and stops the browser's own mini bar), and remembers when the
 * app gets installed. `install()` opens the browser's prompt; it resolves to whether the person accepted.
 */
export function useInstallPrompt() {
  const [available, setAvailable] = useState(false);
  const event = useRef<BeforeInstallPromptEvent | null>(null);
  const used = useRef(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      event.current = e as BeforeInstallPromptEvent;
      used.current = false;
      setAvailable(true);
    };
    const onInstalled = () => {
      try {
        localStorage.setItem(INSTALLED_KEY, "1");
      } catch {
        /* private mode: the app is running from the home screen next time, which also hides the card */
      }
      event.current = null;
      setAvailable(false);
      notifyInstallState();
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    const e = event.current;
    // A browser lets each event be used once; after a dismissed prompt it may or may not fire a new one.
    if (!e || used.current) return "unavailable";
    used.current = true;
    try {
      await e.prompt();
      const { outcome } = await e.userChoice;
      if (outcome === "accepted") {
        try {
          localStorage.setItem(INSTALLED_KEY, "1");
        } catch {
          /* ignore */
        }
        notifyInstallState();
      }
      return outcome;
    } catch {
      return "unavailable";
    }
  }, []);

  return { promptAvailable: available, install };
}
