import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET() {
  const noStore = { "Cache-Control": "no-store, max-age=0" };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();

    if (error || !data?.claims?.sub) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: noStore }
      );
    }

    return NextResponse.json(
      {
        status: "ok",
        integrations: {
          supabase: Boolean(
            process.env.NEXT_PUBLIC_SUPABASE_URL &&
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
          )
        },
      },
      { headers: noStore }
    );
  } catch {
    return NextResponse.json(
      { error: "Service unavailable" },
      { status: 503, headers: noStore }
    );
  }
}
