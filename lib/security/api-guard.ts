import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

/** Signed-in AND email-confirmed user, or null. API gate matches pages. */
export async function requireConfirmedUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || !user.email_confirmed_at) return null;
  return user;
}
export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
}

const BUCKETS = new Map<string, number[]>();
/** Per-user sliding-window limit (best effort per server instance). */
export function rateLimited(userId: string, bucket: string, limit: number, windowMs = 60_000) {
  const key = bucket + ":" + userId;
  const now = Date.now();
  const hits = (BUCKETS.get(key) ?? []).filter((at) => now - at < windowMs);
  if (hits.length >= limit) {
    BUCKETS.set(key, hits);
    const retryAfter = Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(retryAfter) } },
    );
  }
  hits.push(now);
  BUCKETS.set(key, hits);
  if (BUCKETS.size > 5000) for (const [k, v] of BUCKETS) if (!v.some((at) => now - at < windowMs)) BUCKETS.delete(k);
  return null;
}
