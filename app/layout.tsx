import type { Metadata, Viewport } from "next";
import { Caveat, Figtree, Fraunces } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { publicEnv } from "@/lib/env";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: "600",
  display: "swap",
});

// Handwriting: wall captions only (concept C)
const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: "600",
  display: "swap",
});

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

// Page metadata is public even though page content is not, so keep it generic.
export const metadata: Metadata = {
  title: { default: publicEnv.appName, template: `%s · ${publicEnv.appName}` },
  description: "Who is free, when, and where should we go.",
  applicationName: publicEnv.appName,
  openGraph: {
    title: `A plan on ${publicEnv.appName}`,
    description: "Open the link to see the plan and RSVP.",
    siteName: publicEnv.appName,
    type: "website",
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#FBF7EF",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${figtree.variable} ${caveat.variable}`}>
      <body className="min-h-dvh bg-paper text-ink">
        {children}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
