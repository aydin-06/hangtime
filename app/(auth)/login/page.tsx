import { redirect } from "next/navigation";
import { LoginForm } from "./LoginForm";
import { getProfile, getSession } from "@/lib/auth";
import { safeNext } from "@/lib/redirect";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNext(first(sp.next));
  const error = first(sp.error);

  const { userId } = await getSession();
  if (userId) {
    const profile = await getProfile();
    if (profile) redirect(next);
    redirect(next === "/" ? "/join" : `/join?next=${encodeURIComponent(next)}`);
  }

  return (
    <div>
      <h1 className="text-2xl">Sign in</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        We&apos;ll email you a sign-in code. No password.
      </p>

      {/* Provider buttons (for example "Continue with Google") go here later. Empty in v1. */}
      <div data-slot="auth-providers" className="empty:hidden" />

      <LoginForm next={next} initialError={error} />
    </div>
  );
}
