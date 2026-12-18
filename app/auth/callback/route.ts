import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const requestedNext = url.searchParams.get("next") ?? "/";
  const next = requestedNext === "/reset-password" ? "/reset-password" : requestedNext === "/settings" ? "/settings" : "/";

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=google_auth_failed", url.origin));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(new URL("/login?error=google_auth_failed", url.origin));
  }

  const { data: { user } } = await supabase.auth.getUser();
  const profileName = typeof user?.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : typeof user?.user_metadata?.name === "string" ? user.user_metadata.name.trim() : "";
  if (profileName && typeof user?.user_metadata?.full_name !== "string") {
    await supabase.auth.updateUser({ data: { full_name: profileName } });
  }
  const destination = profileName ? next : "/complete-profile";
  return NextResponse.redirect(new URL(destination, url.origin));
}
