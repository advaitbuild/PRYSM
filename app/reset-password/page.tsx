"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      setMessage("Supabase is not configured. Please contact the administrator.");
      return;
    }
    const client = createClient(url, key);
    client.auth.getSession().then(({ data, error }) => {
      if (error || !data.session) {
        setMessage("This reset link is invalid or has expired. Request a new one.");
      } else {
        setReady(true);
      }
    }).catch(() => setMessage("We couldn't verify this reset link. Please request a new one."));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    if (password.length < 8) {
      setMessage("Use a password with at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setMessage("The passwords do not match.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) {
        setMessage("Supabase is not configured.");
        return;
      }
      const client = createClient(url, key);
      const { error } = await client.auth.updateUser({ password });
      if (error) {
        setMessage(error.message);
        return;
      }
      setSaved(true);
      setMessage("Your password has been updated. You can now sign in with the new password.");
    } catch {
      setMessage("We couldn't update your password. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-brand">PRYSM</div>
        <h1>Choose a new password.</h1>
        <p className="auth-subtitle">Use at least 8 characters for your new password.</p>
        {ready && !saved && <form className="auth-form" onSubmit={submit}>
          <label>New password<input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
          <label>Confirm password<input required minLength={8} type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
          <button className="auth-submit" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
        </form>}
        {message && <p role="status" className="auth-message">{message}</p>}
        {saved && <Link className="auth-switch" href="/login">Go to sign in</Link>}
        {!ready && !saved && <Link className="auth-switch" href="/forgot-password">Request another reset link</Link>}
      </section>
    </main>
  );
}
