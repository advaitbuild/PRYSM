// CSRF guard for state-changing API routes.
//
// Browsers always send Origin on POST fetch/XHR, so a present Origin must
// match the app origin exactly. When Origin is absent we fall back to the
// Referer origin, then to Sec-Fetch-Site: same-origin. If none of those
// prove a same-origin request, the request is rejected (403) — a bare
// cross-site form/fetch cannot forge any of these headers.
export function isSameOriginRequest(request: {
  url: string;
  headers: { get(name: string): string | null };
}): boolean {
  let appOrigin: string;
  try {
    appOrigin = new URL(request.url).origin;
  } catch {
    return false;
  }
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).origin === appOrigin;
    } catch {
      return false;
    }
  }
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).origin === appOrigin;
    } catch {
      return false;
    }
  }
  return request.headers.get("sec-fetch-site") === "same-origin";
}
