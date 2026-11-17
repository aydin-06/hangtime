"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Signed photo links last an hour; refresh a little before that. */
export const PHOTO_REFRESH_MS = 50 * 60 * 1000;

/**
 * Pin photos are plain HTML inside Leaflet, so there is no onerror to rely on. This checks each photo link
 * once with an off-screen image after mount, and returns the ids whose photo failed to load so the pin can
 * be redrawn with the initial. It checks again whenever the links change (for example after a refresh).
 */
export function useBrokenPhotos(photos: { id: string; url: string | null | undefined }[]): Set<string> {
  const [broken, setBroken] = useState<Set<string>>(() => new Set());
  const key = photos.map((p) => `${p.id}|${p.url ?? ""}`).join(",");

  useEffect(() => {
    const probes = photos
      .filter((p): p is { id: string; url: string } => !!p.url)
      .map((p) => {
        const img = new Image();
        img.onerror = () => setBroken((prev) => new Set(prev).add(p.id));
        img.src = p.url;
        return img;
      });
    return () => {
      for (const img of probes) img.onerror = null;
      setBroken(new Set()); // new links get a fresh check
    };
    // `key` stands for the photos' ids and links
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return broken;
}

/**
 * Keeps signed photo links fresh on a long-open page: once the page's data is older than 50 minutes it is
 * refreshed (the server signs new links), checked every minute and when the tab becomes visible again.
 * `dataKey` changes whenever fresh data arrives, which restarts the clock.
 */
export function useRefreshBeforeExpiry(dataKey: string, ms: number = PHOTO_REFRESH_MS) {
  const router = useRouter();
  const loadedAt = useRef(0); // set by the effect below, which also runs on mount

  useEffect(() => {
    loadedAt.current = Date.now();
  }, [dataKey]);

  useEffect(() => {
    const check = () => {
      if (Date.now() - loadedAt.current < ms) return;
      loadedAt.current = Date.now();
      router.refresh();
    };
    const timer = setInterval(check, 60_000);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, ms]);
}
