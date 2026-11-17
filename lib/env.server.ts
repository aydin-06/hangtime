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

/**
 * Claude's curation (wall arranging, blurbs, shortening) reuses the Hopscotch provider.
 * HOPSCOTCH_CURATION_MODEL is optional and falls back to HOPSCOTCH_MODEL.
 */
export function curationEnv() {
  return {
    apiKey: process.env.HOPSCOTCH_API_KEY || "",
    baseUrl: process.env.HOPSCOTCH_BASE_URL || "",
    model: process.env.HOPSCOTCH_CURATION_MODEL || process.env.HOPSCOTCH_MODEL || "",
  };
}

export function curationAvailable(): boolean {
  const e = curationEnv();
  return !!(e.apiKey && e.baseUrl && e.model);
}

/**
 * Reading a calendar screenshot needs a model that accepts images. HOPSCOTCH_VISION_MODEL falls back to
 * HOPSCOTCH_CURATION_MODEL, then HOPSCOTCH_MODEL. Which Hopscotch models take images is the owner's to
 * confirm in the Hopscotch dashboard; a model that can't gets a "not set up" message, not a crash.
 */
export function visionEnv() {
  return {
    apiKey: process.env.HOPSCOTCH_API_KEY || "",
    baseUrl: process.env.HOPSCOTCH_BASE_URL || "",
    model: process.env.HOPSCOTCH_VISION_MODEL || process.env.HOPSCOTCH_CURATION_MODEL || process.env.HOPSCOTCH_MODEL || "",
  };
}

export function visionAvailable(): boolean {
  const e = visionEnv();
  return !!(e.apiKey && e.baseUrl && e.model);
}

/** All required variables (public + chatbot) that are not set. */
export function getMissingEnv(): string[] {
  return [...getMissingPublicEnv(), ...getMissingChatEnv()];
}
