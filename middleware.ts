import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const isDev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    // youtube.com host: fallback for browsers without strict-dynamic
    // support (older Safari), where it would otherwise block the YouTube
    // IFrame API script and Music would silently never play. Browsers
    // with strict-dynamic ignore the host allowlist.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://www.youtube.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.googleusercontent.com https://i.ytimg.com https://*.supabase.co",
    "font-src 'self' data:",
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.youtube.com https://www.youtube-nocookie.com https://geocoding-api.open-meteo.com https://api.bigdatacloud.net https://photon.komoot.io https://nominatim.openstreetmap.org${isDev ? " ws: http://localhost:*" : ""}`,
    "frame-src blob: https://www.youtube-nocookie.com https://www.youtube.com",
    "media-src 'self' blob: data:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://*.supabase.co",
    "frame-ancestors 'none'",
    "worker-src 'self' blob:",
    "upgrade-insecure-requests",
    "report-uri /api/csp-report",
    "report-to csp-endpoint",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  const nextRequest = { headers: requestHeaders };
  const withCsp = (response: NextResponse) => {
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
    response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
    response.headers.set("Reporting-Endpoints", `csp-endpoint="${new URL("/api/csp-report", request.url).toString()}"`);
    return response;
  };
  const nextResponse = () => withCsp(NextResponse.next({ request: nextRequest }));
  requestHeaders.set("Content-Security-Policy", csp);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return withCsp(new NextResponse("Authentication service is not configured.", { status: 503 }));
  }

  let response = nextResponse();
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    auth: { flowType: "pkce", autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(cookiesToSet, cacheHeaders) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set("cookie", request.cookies.toString());
        response = nextResponse();
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        if (cacheHeaders) Object.entries(cacheHeaders).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  // getUser() supplies the authoritative email_confirmed_at field.
  const { data: { user }, error } = await supabase.auth.getUser();
  const userId = !error && user?.email_confirmed_at ? user.id : null;
  const pathname = request.nextUrl.pathname;
  // Root is the opening page for logged-out visitors and home for
  // signed-in users, so it is not redirected to /login.
  const isProtected = pathname.startsWith("/settings") || pathname.startsWith("/workspace");

  if (isProtected && !userId) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
    return withCsp(redirect);
  }
  if (pathname === "/login" && userId) {
    const redirect = NextResponse.redirect(new URL("/", request.url));
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
    return withCsp(redirect);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|offline|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
