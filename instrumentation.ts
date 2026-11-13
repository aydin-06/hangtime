// Runs once when the server starts. Logs a clear message naming any missing
// environment variable. The app itself shows a setup screen for missing
// public variables (see proxy.ts) and an "assistant unavailable" state for
// missing HOPSCOTCH_* variables, so the rest of the app keeps working.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const { getMissingEnv } = await import("./lib/env.server");
  const missing = getMissingEnv();
  if (missing.length > 0) {
    console.error(
      `[hangtime] Missing required environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. See .env.example and README.md.`,
    );
  }
}
