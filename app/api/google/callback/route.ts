import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { googleConnectionsClient } from "@/lib/supabase/admin";
import { decryptGoogleTokens, encryptGoogleTokens, googleOAuthConfig, GOOGLE_SERVICES, isGoogleService } from "@/lib/google-oauth";

export const runtime = "nodejs";

type GoogleTokenSet = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
  scope?: string;
  token_type?: string;
};

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const fail = (reason: string) => {
    const response = NextResponse.redirect(new URL("/settings?google_error=" + encodeURIComponent(reason), origin));
    response.cookies.delete("prysm_google_oauth_state");
    return response;
  };
  const code = request.nextUrl.searchParams.get("code");
  const returnedState = request.nextUrl.searchParams.get("state");
  const storedState = request.cookies.get("prysm_google_oauth_state")?.value ?? "";
  const [expectedState, service] = storedState.split(":");
  const connectAll = service === "all";
  const stateOk = Boolean(returnedState && expectedState
    && returnedState.length === expectedState.length
    && timingSafeEqual(Buffer.from(returnedState), Buffer.from(expectedState)));
  if (!code || !stateOk || (!connectAll && !isGoogleService(service ?? null))) {
    return fail("oauth_state_invalid");
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user || !user.email_confirmed_at) return fail("session_expired");

  try {
    const { clientId, clientSecret, redirectUri } = googleOAuthConfig();
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: clientId, client_secret: clientSecret,
        redirect_uri: redirectUri, grant_type: "authorization_code",
      }),
      cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    const tokenResult = await tokenResponse.json() as GoogleTokenSet & { error?: string };
    if (!tokenResponse.ok || !tokenResult.access_token) throw new Error("Google token exchange failed.");

    const { data: existing, error: readError } = await (await googleConnectionsClient())
      .from("google_connections").select("encrypted_tokens,granted_scopes,connected_services")
      .eq("user_id", user.id).maybeSingle();
    if (readError) throw readError;

    const previous = existing?.encrypted_tokens
      ? decryptGoogleTokens<GoogleTokenSet>(existing.encrypted_tokens)
      : null;
    const tokens: GoogleTokenSet = {
      ...tokenResult,
      refresh_token: tokenResult.refresh_token ?? previous?.refresh_token,
      scope: tokenResult.scope ?? (existing?.granted_scopes ?? []).join(" "),
      expires_at: Date.now() + (tokenResult.expires_in ?? 3600) * 1000,
    };
    if (!tokens.refresh_token) throw new Error("Google did not return a refresh token. Disconnect PRYSM from your Google Account security settings and try again.");

    const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: "Bearer " + tokens.access_token }, cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    const profile = profileResponse.ok ? await profileResponse.json() as { email?: string } : {};
    const scopes = [...new Set(String(tokens.scope ?? "").split(" ").filter(Boolean))];
    const grantedServices = Object.entries(GOOGLE_SERVICES)
      .filter(([, config]) => config.scopes.every(scope => scopes.includes(scope)))
      .map(([key]) => key);

    const { error: saveError } = await (await googleConnectionsClient()).from("google_connections").upsert({
      user_id: user.id,
      encrypted_tokens: encryptGoogleTokens(tokens),
      google_email: profile.email ?? user.email ?? null,
      granted_scopes: scopes,
      connected_services: grantedServices,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (saveError) throw saveError;

    const response = NextResponse.redirect(new URL("/settings?google_connected=" + (connectAll ? "all" : service), origin));
    response.cookies.delete("prysm_google_oauth_state");
    return response;
  } catch (cause) {
    // Detail stays in the server log; the browser only ever sees a fixed code.
    console.error("Google OAuth callback failed:", cause);
    return fail("oauth_failed");
  }
}
