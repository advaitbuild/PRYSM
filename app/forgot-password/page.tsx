"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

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
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + "/auth/callback?next=%2Freset-password",
      });
      if (error) {
        setMessage(error.message);
        return;
      }
      setSent(true);
      setMessage("If an account exists for that email, a password reset link will be sent.");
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
        <h1>Reset your password.</h1>
        <p className="auth-subtitle">Enter your account email and we&apos;ll send a secure reset link.</p>
        <form className="auth-form" onSubmit={submit}>
          <label>Email<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
          <button className="auth-submit" disabled={busy || sent}>{busy ? "Sending…" : sent ? "Email requested" : "Send reset link"}</button>
        </form>
        {message && <p role="status" className="auth-message">{message}</p>}
        <Link className="auth-switch" href="/login">Back to sign in</Link>
      </section>
    </main>
  );
}
