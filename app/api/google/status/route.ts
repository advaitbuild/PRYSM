import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const { data, error } = await supabase.from("google_connections")
    .select("google_email,granted_scopes,connected_services,updated_at")
    .eq("user_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Google connection status is unavailable." }, { status: 503 });
  return NextResponse.json({
    connected: Boolean(data),
    email: data?.google_email ?? null,
    scopes: data?.granted_scopes ?? [],
    services: data?.connected_services ?? [],
    updatedAt: data?.updated_at ?? null,
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
