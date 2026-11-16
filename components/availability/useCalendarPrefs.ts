"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { DEFAULT_PREFS, PREFS_KEY, parsePrefs, type CalendarPrefs } from "@/lib/calendar-prefs";

// The group calendar's choices live in localStorage, per device. useSyncExternalStore renders the
// defaults on the server and during hydration, then switches to the saved values, so there is no
// hydration mismatch and no setState-in-an-effect. If storage is blocked (private windows), choices
// are kept in memory for the session instead.

let memory: string | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === PREFS_KEY || e.key === null) {
      memory = null; // another tab changed it: re-read
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): string | null {
  if (memory !== null) return memory;
  try {
    return window.localStorage.getItem(PREFS_KEY);
  } catch {
    return null;
  }
}

const getServerSnapshot = () => null;

export function useCalendarPrefs(): readonly [CalendarPrefs, (patch: Partial<CalendarPrefs>) => void] {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const prefs = useMemo(() => (raw === null ? DEFAULT_PREFS : parsePrefs(raw)), [raw]);

  const update = useCallback((patch: Partial<CalendarPrefs>) => {
    const next = JSON.stringify({ ...parsePrefs(getSnapshot()), ...patch });
    memory = next;
    try {
      window.localStorage.setItem(PREFS_KEY, next);
    } catch {
      /* storage blocked: the in-memory copy still works for this visit */
    }
    notify();
  }, []);

  return [prefs, update] as const;
}
