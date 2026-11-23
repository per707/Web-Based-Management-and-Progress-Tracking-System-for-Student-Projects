import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseServiceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

// Server-side admin client using service_role key to manage private Storage and bypass RLS on server tasks
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export const SUBMISSIONS_BUCKET = "submissions";

/**
 * Returns true when running with local disk storage (`STORAGE_DRIVER=local`),
 * keeping local development independent of Supabase Cloud Storage.
 */
export function isLocalStorageDriver(): boolean {
  return process.env.STORAGE_DRIVER === "local";
}

