"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

// Leaflet touches `window`, so the map is only ever loaded in the browser.
function MapSkeleton() {
  return <Skeleton className="h-full min-h-64 w-full rounded-2xl" />;
}

export const CampusMapClient = dynamic(() => import("./CampusMap"), {
  ssr: false,
  loading: MapSkeleton,
});

export const PickMapClient = dynamic(() => import("./PickMap"), {
  ssr: false,
  loading: MapSkeleton,
});
