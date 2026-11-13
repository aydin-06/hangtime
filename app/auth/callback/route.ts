import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/redirect";

/**
 * Handles every Supabase code exchange, not only magic links:
 *  - `?code=`            PKCE code (magic link, and OAuth providers later)
 *  - `?token_hash=&type=` token-hash email links (open in any browser)
 * Honors `?next=` (or the ht_next cookie set at login) and sends non-members to /join.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const providerError = searchParams.get("error_description") ?? searchParams.get("error");
  const next = safeNext(searchParams.get("next") ?? request.cookies.get("ht_next")?.value);

  const fail = (reason: string) => {
    const url = new URL("/login", origin);
    url.searchParams.set("error", reason);
    if (next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  };

  if (providerError) return fail(providerError);

  const supabase = await createClient();
  let error: { message: string } | null = null;

  if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else if (tokenHash && type) {
    ({ error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash }));
  } else {
    return fail("That sign-in link is missing information. Request a new one.");
  }
  if (error) {
    return fail(
      "That sign-in link has expired or was already used. Request a new one.",
    );
  }

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  let isMember = false;
  if (userId) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    isMember = !!profile;
  }

  const destination = isMember
    ? new URL(next, origin)
    : (() => {
        const u = new URL("/join", origin);
        if (next !== "/") u.searchParams.set("next", next);
        return u;
      })();
  const response = NextResponse.redirect(destination);
  response.cookies.delete("ht_next");
  return response;
}
