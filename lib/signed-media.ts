import "server-only";
import { getSession } from "@/lib/auth";

/**
 * Signed URLs for private media, valid for one hour, created in one batch per page.
 * The app never uses public URLs. Returns a map from storage path to URL.
 */
export async function signPaths(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  if (unique.length === 0) return {};
  const { supabase } = await getSession();
  const { data, error } = await supabase.storage.from("media").createSignedUrls(unique, 3600);
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const row of data) if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}
