import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "frame-src 'none'",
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
  // Next.js reads the CSP request header; x-nonce is available to app code if needed.
  requestHeaders.set("x-nonce", nonce);
  const nextRequest = { headers: requestHeaders };
  const withReportOnlyCsp = (response: NextResponse) => {
    response.headers.set("Content-Security-Policy-Report-Only", csp);
    response.headers.set(
      "Reporting-Endpoints",
      `csp-endpoint="${new URL("/api/csp-report", request.url).toString()}"`
    );
    return response;
  };
  const nextResponse = () =>
    withReportOnlyCsp(NextResponse.next({ request: nextRequest }));

  requestHeaders.set("Content-Security-Policy", csp);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return withReportOnlyCsp(
      new NextResponse("Authentication service is not configured.", { status: 503 })
    );
  }

  let response = nextResponse();

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    auth: {
      flowType: "pkce",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, cacheHeaders) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set("cookie", request.cookies.toString());
        response = nextResponse();
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        if (cacheHeaders) {
          Object.entries(cacheHeaders).forEach(([name, value]) => {
            response.headers.set(name, value);
          });
        }
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();
  const userId = error ? null : data?.claims?.sub;
  const pathname = request.nextUrl.pathname;
  const isProtected = pathname === "/" || pathname.startsWith("/settings");

  if (isProtected && !userId) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
    return withReportOnlyCsp(redirect);
  }

  if (pathname === "/login" && userId) {
    const redirect = NextResponse.redirect(new URL("/", request.url));
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
    return withReportOnlyCsp(redirect);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|offline|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
