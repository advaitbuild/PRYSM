"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import ConstellationAuth, { type ConstellationPhase } from "@/components/constellation-auth";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [phase, setPhase] = useState<ConstellationPhase>("idle");
  const [shakeKey, setShakeKey] = useState(0);

  function fail(text: string) {
    setMessage(text);
    setPhase("error");
    setShakeKey((k) => k + 1);
    window.setTimeout(() => setPhase((p) => (p === "error" ? "idle" : p)), 900);
  }

  function succeed() {
    setPhase("success");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => window.location.replace("/"), reduced ? 0 : 950);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "google_auth_failed") {
      setMessage("Google sign-in could not be completed. Please try again.");
    } else if (params.get("account") === "deleted") {
      setMessage("Your PRYSM account and associated data have been permanently deleted.");
    }
  }, []);

  async function continueWithGoogle() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const client = createClient();
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin + "/auth/callback?next=/",
          scopes: "openid email profile",
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) fail(error.message);
    } catch {
      fail("Google sign-in is not available right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const client = createClient();
      const normalizedEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        fail("Enter a valid email address.");
        return;
      }
      if (mode === "signup" && name.trim().length < 2) {
        fail("Please enter your name (at least 2 characters).");
        return;
      }
      if (mode === "signup" && phone.trim() && !/^\+?[1-9]\d{7,14}$/.test(phone.replace(/[\s()-]/g, ""))) {
        fail("Enter a valid international phone number, or leave it blank.");
        return;
      }
      if (mode === "login") {
        const { data, error } = await client.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) { fail(error.message); return; }
        if (!data.user.email_confirmed_at) {
          await client.auth.signOut();
          fail("Please verify your email using the confirmation link before signing in.");
          return;
        }
        succeed();
        return;
      }
      const metadata: Record<string, string> = { full_name: name.trim() };
      if (phone.trim()) metadata.phone = phone.replace(/[\s()-]/g, "");
      const { data, error } = await client.auth.signUp({
        email: normalizedEmail,
        password,
        options: { data: metadata, emailRedirectTo: window.location.origin + "/auth/callback?next=/" },
      });
      if (error) { fail(error.message); return; }
      if (!data.user?.email_confirmed_at) {
        if (data.session) await client.auth.signOut();
        setMessage("Account created. Check your inbox and verify your email before signing in.");
        return;
      }
      if (data.session) succeed();
      else setMessage("Account created. Check your email to confirm your address, then sign in.");
    } catch {
      fail("We couldn't reach the authentication service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell constellation-shell">
      <ConstellationAuth phase={phase} />
      <section key={shakeKey} className={`auth-card constellation-card${phase === "error" ? " is-shaking" : ""}${phase === "success" ? " is-success" : ""}`}>
        <div className="auth-brand">PRYSM</div>
        <h1>{mode === "login" ? "Welcome back." : "A clearer space starts here."}</h1>
        <p className="auth-subtitle">Your personal workspace for everything that matters.</p>
        <form className="mt-4 flex flex-col gap-3" onSubmit={submit}>
          {mode === "signup" && <Label className="flex flex-col items-stretch gap-1.5"><span>Your name <span className="auth-subtitle">(required)</span></span><Input size="lg" required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Enter your full name" /></Label>}
          <Label className="flex flex-col items-stretch gap-1.5">Email address<Input size="lg" required type="email" autoComplete="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></Label>
          {mode === "signup" && <Label className="flex flex-col items-stretch gap-1.5"><span>Phone number <span className="auth-subtitle">(optional)</span></span><Input size="lg" type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91 98765 43210" /></Label>}
          <Label className="flex flex-col items-stretch gap-1.5">Password<Input size="lg" required minLength={mode === "signup" ? 8 : 6} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === "signup" ? "At least 8 characters" : "Your password"} /></Label>
          <Button type="submit" size="xl" className="mt-1 w-full" loading={busy}>{mode === "login" ? "Sign in" : "Create account"}</Button>
        </form>
        {message && <p role="status" className="auth-message">{message}</p>}
        <div className="auth-actions">
          {mode === "login" && <Link className="auth-action-link" href="/forgot-password">Forgot password?</Link>}
          <span>{mode === "login" ? "New to PRYSM?" : "Already have an account?"}</span>
          <Button variant="link" size="xs" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); setPassword(""); setPhone(""); }}>
            {mode === "login" ? "Create account" : "Sign in"}
          </Button>
        </div>
        <div className="auth-divider auth-google-divider"><span>or</span></div>
        <Button variant="outline" size="xl" className="w-full" onClick={continueWithGoogle} disabled={busy}>
          <GoogleMark /> <span>{busy ? "Connecting…" : mode === "signup" ? "Sign up with Google" : "Continue with Google"}</span>
        </Button>
        <p className="mt-5 text-center text-[13px] text-slate-500">By continuing, you agree to PRYSM’s <Link className="underline decoration-white/20 underline-offset-4 hover:text-white" href="/privacy">Privacy Policy</Link>.</p>
      </section>
    </main>
  );
}

function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" width="18" height="18"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.9c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.38 37.98 46.98 31.9 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>;
}
