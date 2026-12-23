import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Client for google_connections (encrypted Google tokens).
 * With SUPABASE_SERVICE_ROLE_KEY set in Vercel, token rows are touched only
 * server-side with the service role, so the browser session can be revoked
 * from the table entirely (see the RLS hardening migration). Without the
 * key it falls back to the signed-in user's client (legacy behaviour).
 */
export async function googleConnectionsClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    return createSupabaseClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  }
  if (process.env.NODE_ENV === "production") {
    // Fail closed: never touch token rows through a browser session.
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured.");
  }
  return createClient();
}
