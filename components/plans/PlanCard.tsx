import Link from "next/link";
import { MapPin, Mountain, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { RsvpButtons } from "./RsvpButtons";
import { planColor } from "@/lib/colors";
import { fmtRange } from "@/lib/time";
import type { PlanWithRsvps, Profile, RsvpResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: PlanWithRsvps["status"] }) {
  if (status === "confirmed") {
    return <Badge className="bg-sun text-ink hover:bg-sun">Confirmed</Badge>;
  }
  if (status === "cancelled") {
    return <Badge className="bg-danger/12 text-danger hover:bg-danger/12">Cancelled</Badge>;
  }
  return <Badge variant="outline">Proposed</Badge>;
}

export function PlanCard({
  plan,
  where,
  membersById,
  meId,
  showRsvp = false,
  past = false,
  trip = null,
}: {
  plan: PlanWithRsvps;
  where: string;
  membersById: Map<string, Profile & { avatarUrl?: string | null }>;
  meId: string;
  showRsvp?: boolean;
  past?: boolean;
  /** The trip this plan is a meeting for, shown as a chip that links to it. */
  trip?: { name: string; slug: string } | null;
}) {
  const ins = plan.rsvps.filter((r) => r.response === "in");
  const mine = (plan.rsvps.find((r) => r.user_id === meId)?.response ?? null) as RsvpResponse | null;
  const cancelled = plan.status === "cancelled";

  return (
    <article className={cn("card-surface p-4 transition-shadow duration-150 hover:shadow-lg", past && "opacity-80")}>
      <Link
        href={`/plans/${plan.id}`}
        className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-cypress"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className={cn("flex items-start gap-2 font-display text-xl leading-snug", cancelled && "line-through decoration-2")}>
            {/* the plan's colour, the same one it has on the calendar */}
            <span aria-hidden className="mt-2 size-2.5 shrink-0 rounded-full" style={{ background: planColor(plan.color).solid }} />
            <span>{plan.title}</span>
          </h3>
          <StatusBadge status={plan.status} />
        </div>
        <p className="mt-1 text-sm font-medium text-cypress">
          {fmtRange(new Date(plan.starts_at), new Date(plan.ends_at))}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{where}</span>
        </p>
        <div className="mt-3 flex items-center gap-3">
          <div className="flex -space-x-2">
            {ins.slice(0, 6).map((r) => {
              const m = membersById.get(r.user_id);
              return m ? <MemberAvatar key={r.user_id} name={m.display_name} color={m.color} size={28} ring src={m.avatarUrl} /> : null;
            })}
          </div>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Users className="size-4" aria-hidden />
            {ins.length} in · need {plan.min_in}
          </p>
        </div>
      </Link>
      {trip && (
        <Link
          href={`/trips/${trip.slug}`}
          className="mt-3 inline-flex min-h-8 items-center gap-1.5 rounded-full bg-sand px-3 py-1 text-xs font-semibold text-ink no-underline transition-colors duration-150 hover:bg-sand/70"
        >
          <Mountain className="size-3.5" aria-hidden /> {trip.name}
        </Link>
      )}
      {showRsvp && !cancelled && !past && (
        <RsvpButtons
          planId={plan.id}
          initial={mine}
          counts={{
            in: ins.length,
            maybe: plan.rsvps.filter((r) => r.response === "maybe").length,
            out: plan.rsvps.filter((r) => r.response === "out").length,
          }}
          className="mt-4"
        />
      )}
    </article>
  );
}
