import type { Metadata, Viewport } from "next";
import { Caveat, Fredoka, Nunito } from "next/font/google";
import { RegisterServiceWorker } from "@/components/pwa/RegisterServiceWorker";
import { Toaster } from "@/components/ui/sonner";
import { publicEnv } from "@/lib/env";
import "./globals.css";

// Headings, buttons and labels: Fredoka 500 to 700. Never body text, and never under 13 px.
const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

// Handwriting: the Scrapbook and wall captions only
const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: "600",
  display: "swap",
});

// Text: Nunito. Round enough to sit with Fredoka, easy to read small.
const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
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
  // Added to the home screen on iPhone: full screen, named like the app, a dark-on-light status bar (safe on every
  // page; "black-translucent" would put white status text over the sand pages).
  appleWebApp: { capable: true, title: publicEnv.appName, statusBarStyle: "default" },
  // Don't turn plan times and numbers into phone links.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#FFF4DE", // --paper (Sand); the manifest uses the same colour
  width: "device-width",
  initialScale: 1,
  // Lets content run under the notch and home bar; the shell pads itself with env(safe-area-inset-*).
  // (No maximumScale or userScalable: people must still be able to zoom.)
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fredoka.variable} ${nunito.variable} ${caveat.variable}`}>
      <body className="min-h-dvh bg-paper text-ink">
        {children}
        <Toaster position="top-center" />
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
