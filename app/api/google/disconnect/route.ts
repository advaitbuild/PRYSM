import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/security/request-origin";
import { createClient } from "@/lib/supabase/server";
import { googleConnectionsClient } from "@/lib/supabase/admin";
import { decryptGoogleTokens } from "@/lib/google-oauth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user || !user.email_confirmed_at) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await (await googleConnectionsClient()).from("google_connections")
    .select("encrypted_tokens").eq("user_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Could not load the Google connection." }, { status: 503 });

  if (data?.encrypted_tokens) {
    try {
      const tokens = decryptGoogleTokens<{ access_token?: string; refresh_token?: string }>(data.encrypted_tokens);
      const token = tokens.refresh_token ?? tokens.access_token;
      if (token) await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token }), cache: "no-store", signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Always remove the local connection even if Google's revocation endpoint is unavailable.
    }
  }

  const { error: deleteError } = await (await googleConnectionsClient()).from("google_connections").delete().eq("user_id", user.id);
  if (deleteError) return NextResponse.json({ error: "Could not disconnect Google." }, { status: 503 });
  return NextResponse.json({ disconnected: true }, { headers: { "Cache-Control": "no-store" } });
}
