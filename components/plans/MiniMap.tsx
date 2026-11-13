"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

const Inner = dynamic(() => import("./MiniMapInner"), {
  ssr: false,
  loading: () => <Skeleton className="h-full min-h-[150px] w-full rounded-none" />,
});

export function MiniMap(props: { lat: number; lng: number; category: string; name: string }) {
  return <Inner {...props} />;
}
