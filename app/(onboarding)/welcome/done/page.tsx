import { cookies } from "next/headers";
import { Check } from "lucide-react";
import { Polaroid } from "@/components/onboarding/Polaroid";
import { WELCOME_PRIMARY, WELCOME_TEXT_BUTTON, WelcomeHeading } from "@/components/onboarding/parts";
import { finishOnboarding } from "@/lib/actions/onboarding";
import { requireJoined } from "@/lib/auth";
import { getCalendarImports, getGroup, getHomes, getMembers, getMySchedule } from "@/lib/data";
import { AFTER_WELCOME_COOKIE } from "@/lib/onboarding";
import { safeNext } from "@/lib/redirect";
import { cn } from "@/lib/utils";

export default async function DonePage() {
  const { userId, profile } = await requireJoined("/welcome/done");
  const [group, members, homes, schedule, imports] = await Promise.all([getGroup(), getMembers(), getHomes(), getMySchedule(userId), getCalendarImports()]);
  const me = members.find((m) => m.id === userId);
  const hasPhoto = !!profile.avatar_path;
  const hasHome = homes.some((h) => h.user_id === userId);
  const hasCalendar = imports.length > 0 || schedule.blocks.length > 0 || schedule.conflicts.length > 0;
  const saved = safeNext((await cookies()).get(AFTER_WELCOME_COOKIE)?.value, "");

  // The new member first, then up to seven others.
  const faces = [...(me ? [me] : []), ...members.filter((m) => m.id !== userId)].slice(0, 8).map((m) => ({ id: m.id, name: m.display_name, color: m.color, avatarUrl: m.avatarUrl }));
  const first = profile.display_name.trim().split(/\s+/)[0] || profile.display_name;

  const items = [
    { label: "Name and photo", done: hasPhoto },
    { label: "Home pin", done: hasHome },
    { label: "Calendar", done: hasCalendar },
  ];
  const skipped = items.some((i) => !i.done);

  return (
    <div className="flex flex-1 flex-col">
      <Polaroid faces={faces} groupName={group.name} />

      <WelcomeHeading
        title={`You're in, ${first}!`}
        help={`${hasCalendar ? "Your week is on the group calendar." : "Add your busy times any time from the Plan tab."} Now go make something happen.`}
        className="mt-2"
      />

      <ul className="mt-4 space-y-2.5">
        {items.map((i) => (
          <li key={i.label} className="flex items-center gap-3 text-[0.9375rem]">
            <span aria-hidden className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", i.done ? "bg-[#DCE8DF] text-cypress" : "bg-sand")}>
              {i.done && <Check className="size-3.5" />}
            </span>
            <span>
              {i.label}
              {!i.done && <span className="ml-2 text-sm text-muted-foreground">Not yet</span>}
            </span>
          </li>
        ))}
        {skipped && (
          <li className="flex items-center gap-3 text-[0.9375rem] text-muted-foreground">
            <span aria-hidden className="size-6 shrink-0 rounded-full bg-sand" />
            Finish anything you skipped in Settings
          </li>
        )}
      </ul>

      <div className="mt-auto space-y-1 pt-8">
        <form action={finishOnboarding.bind(null, "plan")}>
          <button type="submit" className={WELCOME_PRIMARY}>
            {saved ? "Continue" : "Make my first plan"}
          </button>
        </form>
        <form action={finishOnboarding.bind(null, "home")}>
          <button type="submit" className={WELCOME_TEXT_BUTTON}>
            Go to Home
          </button>
        </form>
      </div>
    </div>
  );
}
