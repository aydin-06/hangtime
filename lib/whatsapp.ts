import { formatInTimeZone } from "date-fns-tz";
import { TZ, fmtTime } from "./time";

export type PlanMessageInput = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  where: string; // place name or custom location
  tripName?: string | null; // adds "For: <Trip name>" after the place
  inCount: number;
  minIn: number;
  siteUrl: string;
};

/** The exact text sent to the group chat. Real line breaks, WhatsApp bold. */
export function buildPlanMessage(p: PlanMessageInput): string {
  const weekday = formatInTimeZone(p.startsAt, TZ, "EEEE");
  const monthDay = formatInTimeZone(p.startsAt, TZ, "MMM d");
  return [
    `*${p.title}*`,
    `${weekday}, ${monthDay} · ${fmtTime(p.startsAt)}–${fmtTime(p.endsAt)}`,
    `📍 ${p.where}`,
    ...(p.tripName ? [`For: ${p.tripName}`] : []),
    `${p.inCount} in so far · need ${p.minIn}`,
    "",
    `RSVP: ${p.siteUrl.replace(/\/+$/, "")}/plans/${p.id}`,
  ].join("\n");
}

/** Opens WhatsApp's chat picker with the message prefilled (no phone number). */
export function whatsappUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
