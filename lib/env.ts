// Public (browser-safe) environment. Every NEXT_PUBLIC_ variable must be
// referenced literally so Next.js can inline it into the client bundle.
// Server-only variables live in lib/env.server.ts and are never imported here.

export const publicEnv = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "Hangtime",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, ""),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
};

/** Names of required public variables that are not set. */
export function getMissingPublicEnv(): string[] {
  const missing: string[] = [];
  if (!process.env.NEXT_PUBLIC_APP_NAME) missing.push("NEXT_PUBLIC_APP_NAME");
  if (!process.env.NEXT_PUBLIC_SITE_URL) missing.push("NEXT_PUBLIC_SITE_URL");
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL)
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  return missing;
}

export function missingEnvMessage(missing: string[]): string {
  return `Missing required environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. See .env.example and README.md.`;
}
