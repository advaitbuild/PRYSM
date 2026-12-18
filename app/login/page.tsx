"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const client = createClient();
      const normalizedEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        setMessage("Enter a valid email address.");
        return;
      }
      if (mode === "signup" && !name.trim()) {
        setMessage("Please enter your name.");
        return;
      }
      if (mode === "signup" && phone.trim() && !/^\+?[1-9]\d{7,14}$/.test(phone.replace(/[\s()-]/g, ""))) {
        setMessage("Enter a valid international phone number, or leave it blank.");
        return;
      }
      if (mode === "login") {
        const { data, error } = await client.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) { setMessage(error.message); return; }
        if (!data.user.email_confirmed_at) {
          await client.auth.signOut();
          setMessage("Please verify your email using the confirmation link before signing in.");
          return;
        }
        window.location.replace("/");
        return;
      }
      const metadata: Record<string, string> = { full_name: name.trim() };
      if (phone.trim()) metadata.phone = phone.replace(/[\s()-]/g, "");
      const { data, error } = await client.auth.signUp({
        email: normalizedEmail,
        password,
        options: { data: metadata, emailRedirectTo: window.location.origin + "/auth/callback?next=/" },
      });
      if (error) { setMessage(error.message); return; }
      if (!data.user?.email_confirmed_at) {
        if (data.session) await client.auth.signOut();
        setMessage("Account created. Check your inbox and verify your email before signing in.");
        return;
      }
      if (data.session) window.location.replace("/");
      else setMessage("Account created. Check your email to confirm your address, then sign in.");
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
          {mode === "signup" && <label>Your name<input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="How should we address you?" /></label>}
          <label>Email address<input required type="email" autoComplete="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
          {mode === "signup" && <label>Phone number <span className="auth-subtitle">(optional)</span><input type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91 98765 43210" /></label>}
          <label>Password<input required minLength={6} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" /></label>
          <button className="auth-submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        {message && <p role="status" className="auth-message">{message}</p>}
        {mode === "login" && <Link className="auth-switch" href="/forgot-password">Forgot password?</Link>}
        <button className="auth-switch" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); setPassword(""); setPhone(""); }}>
          {mode === "login" ? "New to PRYSM? Create account" : "Already have an account? Sign in"}
        </button>
      </section>
    </main>
  );
}
