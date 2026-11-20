import { publicEnv } from "@/lib/env";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden pb-[calc(2.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[calc(2.5rem+env(safe-area-inset-top))]">
      {/* A soft golden-hour wash behind the card */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-sun/25 via-terracotta/10 to-transparent"
      />
      <div className="relative w-full max-w-sm">
        <p className="mb-6 text-center font-display text-4xl text-link">
          {publicEnv.appName}
        </p>
        <div className="card-surface p-6">{children}</div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Private. One friend group, by invite only.
        </p>
      </div>
    </div>
  );
}
