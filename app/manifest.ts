import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

// The manifest can't read CSS variables, so the colours are literals. If --paper (Sand) changes, change them here
// and in `viewport.themeColor` (app/layout.tsx) too.
const SAND = "#FFF4DE"; // --paper

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: publicEnv.appName,
    short_name: publicEnv.appName,
    description: "Who is free, when, and where should we go.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: SAND, // the splash screen
    theme_color: SAND,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
