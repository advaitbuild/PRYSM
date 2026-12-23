import { NextResponse } from "next/server";
import { requireConfirmedUser, unauthorized } from "@/lib/security/api-guard";

export const runtime = "nodejs";

export async function GET() {
  const user = await requireConfirmedUser();
  if (!user) return unauthorized();
  return NextResponse.json(
    { status: "ok", integrations: { supabase: true } },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
