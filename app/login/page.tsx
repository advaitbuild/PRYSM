"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    // Remove the legacy localStorage session after switching to HttpOnly cookie-backed SSR auth.
    window.localStorage.removeItem("sb-qtezdbntmfpfpbvvctjk-auth-token");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) {
        setMessage("Supabase is not configured. Please contact the administrator.");
        return;
      }
      const client = createClient(url, key);
      const result = mode === "login"
        ? await client.auth.signInWithPassword({ email: email.trim(), password })
        : await client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin + "/auth/callback?next=/" } });
      if (result.error) {
        setMessage(result.error.message);
        return;
      }
      if (mode === "signup" && !result.data.session) {
        setMessage("Account created. Check your email to confirm your account, then sign in.");
        return;
      }
      window.location.replace("/");
    } catch {
      setMessage("We couldn't reach the authentication service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-brand">PRYSM</div>
        <h1>{mode === "login" ? "Welcome back." : "A clearer space starts here."}</h1>
        <p className="auth-subtitle">Your personal workspace for everything that matters.</p>
        <form className="auth-form" onSubmit={submit}>
          <label>Email<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
          <label>Password<input required minLength={6} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" /></label>
          <button className="auth-submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        {message && <p role="status" className="auth-message">{message}</p>}
        {mode === "login" && <Link className="auth-switch" href="/forgot-password">Forgot password?</Link>}
        <button className="auth-switch" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); }}>
          {mode === "login" ? "New to PRYSM? Create account" : "Already have an account? Sign in"}
        </button>
      </section>
    </main>
  );
}
