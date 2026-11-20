"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { STAGES, stageState, stepFor } from "@/lib/onboarding";
import { cn } from "@/lib/utils";

/**
 * The frame around every welcome step: a back arrow, "Hangtime", Skip, and the four-part progress bar. It reads
 * the address to know which step it is on, and shows nothing on the last screen (Done).
 */
export function WelcomeShell({ appName, children }: { appName: string; children: React.ReactNode }) {
  const path = usePathname();
  const step = stepFor(path);
  const showBar = !!step && step.stage !== null;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col pb-[calc(1.5rem+env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-[calc(0.75rem+env(safe-area-inset-top))]">
      {showBar && step && (
        <header className="shrink-0">
          <div className="grid h-12 grid-cols-[3rem_1fr_3rem] items-center">
            {step.back ? (
              <Link href={step.back} aria-label="Back" className="-ml-2 flex size-11 items-center justify-center rounded-full text-ink hover:bg-sand">
                <ChevronLeft aria-hidden className="size-6" />
              </Link>
            ) : (
              <span />
            )}
            <span className="text-center font-display text-xl text-link">{appName}</span>
            {step.skip ? (
              <Link href={step.skip} className="-mr-2 flex min-h-11 items-center justify-end px-2 text-sm font-semibold text-muted-foreground hover:text-ink">
                Skip
              </Link>
            ) : (
              <span />
            )}
          </div>
          <ol aria-label="Progress" className="mt-1 grid grid-cols-4 gap-1.5">
            {STAGES.map((label, i) => {
              const state = stageState(i, step.stage);
              return (
                <li key={label} aria-current={state === "current" ? "step" : undefined} className="space-y-1">
                  <span aria-hidden className={cn("block h-1 rounded-full", state === "later" ? "bg-line" : "bg-cypress")} />
                  <span className={cn("block text-[0.6875rem]", state === "current" ? "font-bold text-ink" : "text-muted-foreground")}>{label}</span>
                </li>
              );
            })}
          </ol>
        </header>
      )}
      <main className="flex flex-1 flex-col pt-5">{children}</main>
    </div>
  );
}
