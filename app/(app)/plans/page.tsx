import { permanentRedirect } from "next/navigation";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * The plans list moved into the Overview. Old links to /plans keep working: they go to /scheduler, keeping a
 * `week` parameter (the week calendar that used to live here). /plans/new and /plans/[id] are unchanged.
 */
export default async function PlansPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const week = Array.isArray(sp.week) ? sp.week[0] : sp.week;
  permanentRedirect(week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? `/scheduler?week=${week}` : "/scheduler");
}
