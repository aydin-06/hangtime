import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

/**
 * A Supabase client with no member session (role `anon`). Used only by the
 * background calendar sync, which authenticates to the database with a shared
 * secret instead of a user. The service-role key is never used.
 */
export function createAnonClient() {
  return createClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
