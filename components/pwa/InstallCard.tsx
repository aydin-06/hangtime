"use client";

import { useState, useSyncExternalStore } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INSTALL_STATE_EVENT, notifyInstallState, useInstallPrompt } from "@/components/pwa/useInstallPrompt";
import { DISMISSED_KEY, INSTALLED_KEY, installMode, isIOS, isIOSNotSafari, isStandalone } from "@/lib/install";

/** What this device and browser say about installing, as one short string (so it can be compared by value). */
function readDevice(): string {
  const standalone = isStandalone({
    displayModeStandalone: window.matchMedia("(display-mode: standalone)").matches,
    navigatorStandalone: (navigator as Navigator & { standalone?: boolean }).standalone,
  });
  const read = (key: string) => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  };
  const ios = isIOS(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  return [standalone, read(INSTALLED_KEY), read(DISMISSED_KEY), ios, ios && isIOSNotSafari(navigator.userAgent)].map((b) => (b ? "1" : "0")).join("");
}

function subscribe(onChange: () => void) {
  window.addEventListener(INSTALL_STATE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(INSTALL_STATE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The iOS share icon: a box with an arrow pointing up out of it. Decoration; the words carry the meaning. */
function ShareIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="inline size-[18px] align-[-3px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15V3M8 7l4-4 4 4M7 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}

/** A plus in a square, like the Add to Home Screen row. */
function AddIcon() {
  return (
    <span aria-hidden className="inline-flex size-[18px] items-center justify-center rounded-[4px] border-2 border-current align-[-3px]">
      <Plus className="size-3" strokeWidth={3} />
    </span>
  );
}

/**
 * "Put Hangtime on your home screen", on Home. It decides after hydration (the server renders nothing), and hides when the
 * app is already running from the home screen, was installed or dismissed on this device, or can't be installed here.
 * Android and Chrome get an Install button that opens the browser's prompt; iPhone and iPad get the two Share steps.
 */
export function InstallCard() {
  const device = useSyncExternalStore(subscribe, readDevice, () => "server");
  const { promptAvailable, install } = useInstallPrompt();
  const [retry, setRetry] = useState(false);

  if (device === "server") return null;
  const [standalone, installed, dismissed, ios, notSafari] = [...device].map((c) => c === "1");
  const mode = installMode({ standalone, installed, dismissed, ios, promptAvailable });
  if (mode === "hidden") return null;

  function notNow() {
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* private mode: gone for this visit only */
    }
    notifyInstallState();
  }

  async function onInstall() {
    const result = await install();
    if (result === "unavailable") setRetry(true);
  }

  return (
    <section aria-labelledby="install-title" className="relative flex gap-3.5 rounded-[14px] border-2 border-ink bg-surface p-4 pr-12 shadow-[0_3px_0_var(--line)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={48} height={48} className="size-12 shrink-0 rounded-xl border-2 border-ink" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <h2 id="install-title" className="font-display text-lg font-semibold leading-tight">
          Put Hangtime on your home screen
        </h2>
        {mode === "prompt" ? (
          <>
            <p className="text-sm text-muted-foreground">Opens full screen, like an app.</p>
            <Button type="button" onClick={() => void onInstall()}>
              Install Hangtime
            </Button>
            {retry && <p className="text-sm text-muted-foreground">If nothing opened, use your browser&apos;s menu and choose Install app.</p>}
          </>
        ) : (
          <>
            <ol className="space-y-2 text-[0.9375rem]">
              <li className="flex items-start gap-2.5">
                <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-sun text-sm font-bold text-ink">1</span>
                <span className="pt-px">
                  Tap{" "}
                  <span className="whitespace-nowrap">
                    <strong>Share</strong> <ShareIcon />
                  </span>
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-sun text-sm font-bold text-ink">2</span>
                <span className="pt-px">
                  Then <strong>Add to Home</strong>{" "}
                  <span className="whitespace-nowrap">
                    <strong>Screen</strong> <AddIcon />
                  </span>
                </span>
              </li>
            </ol>
            {notSafari && <p className="text-sm text-muted-foreground">In Chrome, the Share button is at the top right.</p>}
          </>
        )}
      </div>
      <button
        type="button"
        aria-label="Not now"
        onClick={notNow}
        className="absolute right-1 top-1 flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-sand hover:text-ink"
      >
        <X className="size-5" aria-hidden />
      </button>
    </section>
  );
}
