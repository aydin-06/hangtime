import { Settings } from "lucide-react";
import type { HowTo } from "@/lib/calendar/how-to";
import { cn } from "@/lib/utils";

/**
 * Small drawings of the screen someone will see at each how-to step, with the thing to tap ringed in sun
 * yellow. They are plain markup, decorative (`aria-hidden`): the step text carries the meaning.
 */
export function StepArt({ id, step }: { id: HowTo["id"]; step: number }) {
  const art = pick(id, step);
  return art ? (
    <div aria-hidden className="mt-2 overflow-hidden rounded-lg border border-line bg-white text-[0.5625rem] leading-none text-ink shadow-sm">
      {art}
    </div>
  ) : null;
}

function Chrome({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <>
      <div className="flex items-center gap-1 border-b border-line bg-sand px-2 py-1.5">
        <span className="size-1.5 rounded-full bg-[#CFC6B6]" />
        <span className="size-1.5 rounded-full bg-[#CFC6B6]" />
        <span className="size-1.5 rounded-full bg-[#CFC6B6]" />
        <span className="ml-1 truncate rounded bg-white px-1.5 py-0.5 text-[0.5rem] text-muted-foreground">{url}</span>
      </div>
      <div className="space-y-1.5 p-2.5">{children}</div>
    </>
  );
}

const Line = ({ w = "60%" }: { w?: string }) => <span className="block h-1.5 rounded-full bg-[#E4DACA]" style={{ width: w }} />;
const Ring = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span className={cn("rounded-md border-2 border-sun bg-[#F3F7F1] px-1.5 py-1", className)}>{children}</span>
);

function pick(id: HowTo["id"], step: number): React.ReactNode {
  if (id === "google") {
    if (step === 0)
      return (
        <Chrome url="calendar.google.com">
          <div className="flex items-center justify-between">
            <span className="space-y-1">
              <Line w="70px" />
              <Line w="40px" />
            </span>
            <span className="flex items-center gap-1.5 font-semibold">
              Settings
              <span className="flex size-6 items-center justify-center rounded-full border-2 border-sun">
                <Settings className="size-3" />
              </span>
            </span>
          </div>
        </Chrome>
      );
    if (step === 1)
      return (
        <Chrome url="calendar.google.com/settings">
          <p className="font-bold">Settings for my calendars</p>
          <Ring className="flex items-center gap-1.5 font-semibold">
            <span className="size-2 rounded-full bg-[#4B7BB5]" /> Your calendar
          </Ring>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#6C8F3C]" />
            <Line w="50px" />
          </span>
        </Chrome>
      );
    return (
      <Chrome url="calendar.google.com/settings">
        <p className="font-bold">Integrate calendar</p>
        <p>Secret address in iCal format</p>
        <div className="flex items-stretch overflow-hidden rounded-md border-2 border-sun">
          <span className="flex-1 truncate px-1.5 py-1 text-muted-foreground">https://calendar.google.com/calendar/ical/…/basic.ics</span>
          <span className="bg-ink px-2 py-1 font-semibold text-white">Copy</span>
        </div>
        <p className="font-semibold text-[#9B3D1E]">Not &quot;Public address&quot;</p>
      </Chrome>
    );
  }
  if (id === "outlook") {
    if (step === 0)
      return (
        <Chrome url="outlook.live.com">
          <div className="flex gap-2">
            <span className="w-14 space-y-1">
              <Line />
              <Ring className="block font-semibold">Calendar</Ring>
            </span>
            <span className="flex-1 space-y-1">
              <p className="font-bold">Shared calendars</p>
              <Line w="80%" />
            </span>
          </div>
        </Chrome>
      );
    if (step === 1)
      return (
        <Chrome url="outlook.live.com">
          <p className="font-bold">Publish a calendar</p>
          <span className="block rounded border border-line px-1.5 py-1">Calendar ▾</span>
          <span className="block rounded border border-line px-1.5 py-1">Can view all details ▾</span>
          <Ring className="inline-block bg-cypress font-semibold text-white">Publish</Ring>
        </Chrome>
      );
    return (
      <Chrome url="outlook.live.com">
        <p className="font-bold">ICS link</p>
        <div className="flex items-stretch overflow-hidden rounded-md border-2 border-sun">
          <span className="flex-1 truncate px-1.5 py-1 text-muted-foreground">https://outlook.live.com/owa/calendar/…/calendar.ics</span>
          <span className="bg-ink px-2 py-1 font-semibold text-white">Copy</span>
        </div>
      </Chrome>
    );
  }
  // Apple: the iPhone steps. The Mac line has no drawing.
  if (step === 0)
    return (
      <div className="mx-auto w-44 space-y-1.5 p-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold">
            <span className="size-2 rounded-full bg-[#C2552D]" /> Your calendar
          </span>
          <span className="flex size-5 items-center justify-center rounded-full border-2 border-sun font-bold text-[#2F5D50]">i</span>
        </div>
        <div className="flex items-center justify-between rounded-md bg-sand px-2 py-1.5">
          <span className="font-semibold">Public Calendar</span>
          <span className="flex h-3.5 w-6 items-center justify-end rounded-full bg-cypress px-0.5">
            <span className="size-2.5 rounded-full bg-white" />
          </span>
        </div>
        <Ring className="block text-center font-semibold text-cypress">Share Link…</Ring>
      </div>
    );
  return null;
}
