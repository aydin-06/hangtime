import "server-only";
import { getMissingPublicEnv } from "./env";

// Server-only environment. Importing this from a client component fails the
// build (see the `server-only` package), so HOPSCOTCH_* can never reach a
// client bundle.

export function chatEnv() {
  return {
    apiKey: process.env.HOPSCOTCH_API_KEY || "",
    baseUrl: process.env.HOPSCOTCH_BASE_URL || "",
    model: process.env.HOPSCOTCH_MODEL || "",
  };
}

export function getMissingChatEnv(): string[] {
  const missing: string[] = [];
  if (!process.env.HOPSCOTCH_API_KEY) missing.push("HOPSCOTCH_API_KEY");
  if (!process.env.HOPSCOTCH_BASE_URL) missing.push("HOPSCOTCH_BASE_URL");
  if (!process.env.HOPSCOTCH_MODEL) missing.push("HOPSCOTCH_MODEL");
  return missing;
}

/** All required variables (public + chatbot) that are not set. */
export function getMissingEnv(): string[] {
  return [...getMissingPublicEnv(), ...getMissingChatEnv()];
}
