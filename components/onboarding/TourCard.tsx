import Link from "next/link";
import { TourCalendar } from "@/components/onboarding/TourCalendar";
import { WELCOME_PRIMARY, WelcomeHeading } from "@/components/onboarding/parts";
import { cn } from "@/lib/utils";

const FACE_COLORS = ["#D9673F", "#6C8F3C", "#4B7BB5", "#C2577A", "#5FA39A", "#A67C52"];
const RING = "ring-[3px] ring-sun ring-offset-1 ring-offset-white";

const POINTS = [
  { n: 1, title: "Green is free time.", text: "The darker it is, the more of you are free." },
  { n: 2, title: "Faces show who.", text: "Tap a block to see everyone who's free." },
  { n: 3, title: "Solid colour is a plan.", text: "Enough people are in, so it's on. Tap to join." },
  { n: 4, title: "Dashed is an idea.", text: "A proposed plan waiting for people to say they're in." },
];

function Dots({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol aria-label={`Tour card ${current} of 3`} className="flex items-center justify-center gap-1.5">
      {[1, 2, 3].map((i) => (
        <li key={i} aria-current={i === current ? "step" : undefined} className={cn("h-1.5 rounded-full", i === current ? "w-[18px] bg-cypress" : "w-1.5 bg-line")} />
      ))}
    </ol>
  );
}

/** One of the three tour cards: a picture of the Plan tab, short copy, a pager and the button. */
export function TourCard({ n }: { n: 1 | 2 | 3 }) {
  return (
    <div className="flex flex-1 flex-col">
      {n === 1 && (
        <>
          <WelcomeHeading title="How the calendar works" help="This is everyone's week on one screen." />
          <div className="mt-4">
            <div role="img" aria-label="A sample week on the Plan tab. Free time is shaded green, darker when more people are free, with faces of who is free. A solid-coloured block is a plan that is on, and a dashed block is a proposed plan.">
              <TourCalendar
                markers={[
                  { n: 1, d: 4, at: 780 },
                  { n: 2, d: 2, at: 625 },
                  { n: 3, d: 5, at: 1110 },
                  { n: 4, d: 3, at: 1135 },
                ]}
              />
            </div>
          </div>
          <ol className="mt-4 space-y-2.5">
            {POINTS.map((p) => (
              <li key={p.n} className="flex gap-3">
                <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-sun text-xs font-bold text-ink">
                  {p.n}
                </span>
                <p className="text-[0.9375rem] leading-snug">
                  <b>{p.title}</b>
                  <br />
                  <span className="text-muted-foreground">{p.text}</span>
                </p>
              </li>
            ))}
          </ol>
        </>
      )}

      {n === 2 && (
        <>
          <WelcomeHeading
            title="Make a plan: tap open time"
            help={
              <>
                See a green block that works? Tap it, then <b className="text-ink">Plan something here</b>. The day, time and who&apos;s free are filled in for you.
              </>
            }
          />
          <div className="mt-4">
            <div role="img" aria-label="The Plan tab dimmed, with one green free block ringed in yellow. A sheet at the bottom reads Thursday, 3 to 5 PM, 6 of 10 free, with their faces and a Plan something here button.">
              <TourCalendar dim className="min-h-[370px]" ringFree={{ d: 3, s: 900, e: 1020 }}>
                <div className="absolute inset-x-2 bottom-2 z-30 space-y-2 rounded-2xl bg-white p-3 shadow-[0_-4px_16px_rgba(30,42,38,.2)]">
                  <span className="mx-auto block h-1 w-8 rounded-full bg-line" />
                  <p className="text-[15px] font-bold leading-tight">Thu, 3 to 5 PM</p>
                  <p className="-mt-1 text-xs text-muted-foreground">6 of 10 free</p>
                  <span className="flex">
                    {FACE_COLORS.map((c, i) => (
                      <span key={i} className="-mr-1.5 size-6 rounded-full border-2 border-white" style={{ background: c }} />
                    ))}
                  </span>
                  <span className={cn("flex h-10 items-center justify-center rounded-full bg-cypress text-sm font-semibold text-white", RING)}>Plan something here</span>
                </div>
              </TourCalendar>
            </div>
          </div>
        </>
      )}

      {n === 3 && (
        <>
          <WelcomeHeading
            title="Or tap New plan"
            help={
              <>
                Already know what you want to do? Tap <b className="text-ink">New plan</b> at the top of the Plan tab and fill in the details.
              </>
            }
          />
          <div className="mt-4">
            <div role="img" aria-label="The Plan tab dimmed, with the New plan button ringed in yellow and a small form open: What's the plan, Starts, Ends, Where, Minimum people, and a Post plan button.">
              <TourCalendar dim ringNewPlan className="min-h-[400px]">
                <div className="absolute inset-x-4 bottom-4 top-14 z-30 space-y-1.5 overflow-hidden rounded-2xl bg-white p-3 shadow-[0_6px_20px_rgba(30,42,38,.25)]">
                  <p className="font-display text-lg leading-none">New plan</p>
                  {[
                    ["What's the plan?", "Late-night boba"],
                    ["Starts", "Sat, 9 PM"],
                    ["Ends", "Sat, 10 PM"],
                    ["Where", "Coho"],
                    ["Minimum people", "3"],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="text-[8px] font-bold tracking-wide text-muted-foreground">{label}</p>
                      <p className="rounded-md border border-line px-2 py-1 text-[10px]">{value}</p>
                    </div>
                  ))}
                  <span className="mt-1 flex h-7 items-center justify-center rounded-full bg-cypress text-[11px] font-semibold text-white">Post plan</span>
                </div>
              </TourCalendar>
            </div>
          </div>
          <p className="mt-3 text-[0.9375rem] leading-snug text-muted-foreground">Your plan goes up as an idea. Once enough people are in, it&apos;s on.</p>
        </>
      )}

      <div className="mt-auto space-y-4 pt-6">
        <Dots current={n} />
        <Link href={n === 3 ? "/welcome/done" : `/welcome/tour/${n + 1}`} className={WELCOME_PRIMARY}>
          {n === 3 ? "Got it" : "Next"}
        </Link>
      </div>
    </div>
  );
}
