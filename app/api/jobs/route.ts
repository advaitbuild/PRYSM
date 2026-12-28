import { NextRequest, NextResponse, after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { googleConnectionsClient } from "@/lib/supabase/admin";
import { requireConfirmedUser, rateLimited, NO_STORE } from "@/lib/security/api-guard";
import { isSameOriginRequest } from "@/lib/security/request-origin";
import { parseYouTubePlaylistLink } from "@/lib/music";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Pragmatic background queue on the existing stack — no Redis, no new
 * service. POST creates a row in background_jobs and returns at once;
 * the heavy work runs after the response (Next.js `after()`), updating
 * the row queued -> running -> done/failed. The client polls GET.
 * If the migration has not been run yet, POST returns 501 and the
 * client falls back to the direct synchronous import.
 */

async function processPlaylistImport(jobId: string, playlistId: string, origin: string, cookie: string) {
  const admin = await googleConnectionsClient();
  await admin.from("background_jobs")
    .update({ status: "running", updated_at: new Date().toISOString() })
    .eq("id", jobId);
  try {
    const response = await fetch(
      `${origin}/api/youtube/playlist?list=${encodeURIComponent(playlistId)}`,
      { headers: { cookie }, cache: "no-store", signal: AbortSignal.timeout(110_000) },
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      await admin.from("background_jobs").update({
        status: "failed",
        error: typeof result?.error === "string" ? result.error : "import-failed",
        result,
        updated_at: new Date().toISOString(),
      }).eq("id", jobId);
      return;
    }
    await admin.from("background_jobs").update({
      status: "done", result, error: null, updated_at: new Date().toISOString(),
    }).eq("id", jobId);
  } catch {
    await admin.from("background_jobs").update({
      status: "failed", error: "import-failed", updated_at: new Date().toISOString(),
    }).eq("id", jobId);
  }
}

export async function POST(request: NextRequest) {
  const user = await requireConfirmedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE });
  }
  const limited = rateLimited(user.id, "jobs", 10);
  if (limited) return limited;

  const body = await request.json().catch(() => ({})) as { type?: string; playlistId?: string };
  if (body.type !== "playlist-import") {
    return NextResponse.json({ error: "Unknown job type." }, { status: 400, headers: NO_STORE });
  }
  const playlistId = parseYouTubePlaylistLink(String(body.playlistId ?? "").slice(0, 500));
  if (!playlistId) {
    return NextResponse.json({ error: "invalid-playlist" }, { status: 400, headers: NO_STORE });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("background_jobs")
    .insert({ user_id: user.id, type: "playlist-import", input: { playlistId } })
    .select("id,status").single();
  if (error || !data) {
    // Table missing (migration not run) or RLS refusal: tell the client
    // to use the direct import path instead of failing the user.
    return NextResponse.json({ configured: false, error: "queue-unavailable" }, { status: 501, headers: NO_STORE });
  }

  const origin = request.nextUrl.origin;
  const cookie = request.headers.get("cookie") ?? "";
  after(async () => {
    await processPlaylistImport(data.id, playlistId, origin, cookie);
  });

  return NextResponse.json({ jobId: data.id, status: data.status }, { status: 202, headers: NO_STORE });
}

export async function GET(request: NextRequest) {
  const user = await requireConfirmedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid job id." }, { status: 400, headers: NO_STORE });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("background_jobs")
    .select("id,type,status,result,error,created_at,updated_at")
    .eq("id", id).eq("user_id", user.id).maybeSingle();
  if (error || !data) {
    return NextResponse.json({ error: "Job not found." }, { status: 404, headers: NO_STORE });
  }
  return NextResponse.json(data, { headers: NO_STORE });
}
