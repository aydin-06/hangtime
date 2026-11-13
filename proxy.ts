import { NextResponse, type NextRequest } from "next/server";
import {
  getMissingPublicEnv,
  missingEnvMessage,
} from "@/lib/env";
import { redirectWithCookies, updateSession } from "@/lib/supabase/middleware";

// Next.js 16 renamed `middleware` to `proxy`. Same job: gate every route.
// Signed-out visitors go to /login, signed-in non-members go to /join.
const OPEN_PATHS = ["/login", "/join", "/auth/callback"];

function setupPage(missing: string[]) {
  const message = missingEnvMessage(missing);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Setup needed</title><style>body{margin:0;background:#FBF7EF;color:#1E2A26;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px}main{max-width:520px;background:#fff;border:1px solid #E4DACA;border-radius:16px;padding:28px;box-shadow:0 8px 24px rgba(30,42,38,.06)}h1{font-family:Georgia,serif;margin:0 0 12px}code{background:#F3ECDF;padding:2px 6px;border-radius:6px}</style></head><body><main><h1>Setup needed</h1><p>${message.replace(/[<>&]/g, "")}</p><p>Set ${missing.map((m) => `<code>${m}</code>`).join(", ")} in your environment, then redeploy.</p></main></body></html>`;
  return new NextResponse(html, {
    status: 503,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export async function proxy(request: NextRequest) {
  const missing = getMissingPublicEnv();
  if (missing.length > 0) return setupPage(missing);

  const { response, userId, isMember } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  // API routes authenticate themselves and answer 401 instead of redirecting.
  if (pathname.startsWith("/api/")) return response;

  const isOpen = OPEN_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  if (isOpen) return response;

  if (!userId) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return redirectWithCookies(response, url);
  }

  if (!isMember) {
    const url = request.nextUrl.clone();
    url.pathname = "/join";
    url.search = "";
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return redirectWithCookies(response, url);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
