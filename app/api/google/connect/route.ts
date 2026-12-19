import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { decryptGoogleTokens, googleOAuthConfig, GOOGLE_SERVICES, isGoogleService } from "@/lib/google-oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.redirect(new URL("/login", request.url));

  const service = request.nextUrl.searchParams.get("service");
  const connectAll = service === "all";
  if (!connectAll && !isGoogleService(service)) return NextResponse.json({ error: "Unknown Google service." }, { status: 400 });
  const requestedScopes = connectAll
    ? Object.values(GOOGLE_SERVICES).flatMap(item => item.scopes)
    : GOOGLE_SERVICES[service as keyof typeof GOOGLE_SERVICES].scopes;

  try {
    const { clientId, redirectUri } = googleOAuthConfig();
    const { data: existing } = await supabase.from("google_connections")
      .select("encrypted_tokens").eq("user_id", user.id).maybeSingle();
    const hasRefreshToken = existing?.encrypted_tokens
      ? Boolean(decryptGoogleTokens<{ refresh_token?: string }>(existing.encrypted_tokens).refresh_token)
      : false;
    const state = randomBytes(32).toString("hex");
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: ["openid", "email", "profile", ...requestedScopes].join(" "),
      access_type: "offline",
      include_granted_scopes: "true",
      state,
      ...(hasRefreshToken ? {} : { prompt: "consent" }),
    });
    const response = NextResponse.redirect("https://accounts.google.com/o/oauth2/v2/auth?" + params.toString());
    response.cookies.set("prysm_google_oauth_state", state + ":" + service, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
      path: "/api/google/callback", maxAge: 10 * 60,
    });
    return response;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Google connection could not start.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
