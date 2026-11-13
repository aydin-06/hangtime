import { redirect } from "next/navigation";
import { JoinForm } from "./JoinForm";
import { getProfile, getSession } from "@/lib/auth";
import { safeNext } from "@/lib/redirect";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function JoinPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNext(first(sp.next));

  const { userId } = await getSession();
  if (!userId) {
    redirect(next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`);
  }
  if (await getProfile()) redirect(next);

  return (
    <div>
      <h1 className="text-2xl">Join the group</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter the invite code your friend shared and pick the name the group will see.
      </p>
      <JoinForm next={next} />
    </div>
  );
}
