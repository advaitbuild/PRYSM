import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { googleConnectionsClient } from "@/lib/supabase/admin";
import { GOOGLE_SERVICES } from "@/lib/google-oauth";

export const runtime = "nodejs";

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user || !user.email_confirmed_at) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const { data, error } = await (await googleConnectionsClient()).from("google_connections")
    .select("google_email,granted_scopes,connected_services,updated_at")
    .eq("user_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Google connection status is unavailable." }, { status: 503 });
  const scopes: string[] = data?.granted_scopes ?? [];
  const services = Object.entries(GOOGLE_SERVICES)
    .filter(([, config]) => config.scopes.every(scope => scopes.includes(scope)))
    .map(([key]) => key);
  return NextResponse.json({
    connected: Boolean(data),
    email: data?.google_email ?? null,
    scopes,
    services,
    updatedAt: data?.updated_at ?? null,
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
