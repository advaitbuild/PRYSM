"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [awaitingOtp, setAwaitingOtp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    window.localStorage.removeItem("sb-qtezdbntmfpfpbvvctjk-auth-token");
  }, []);

  const isPhone = (value: string) => /^\+?[1-9]\d{7,14}$/.test(value.replace(/[\s()-]/g, ""));
  const normalizedPhone = () => identifier.replace(/[\s()-]/g, "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const client = createClient();
      if (awaitingOtp) {
        const { error } = await client.auth.verifyOtp({ phone: normalizedPhone(), token: otp.trim(), type: "sms" });
        if (error) { setMessage(error.message); return; }
        window.location.replace("/");
        return;
      }
      const value = identifier.trim();
      const phoneLogin = isPhone(value);
      if (mode === "signup" && !name.trim()) { setMessage("Please enter your name."); return; }
      if (!phoneLogin && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        setMessage("Enter a valid email address or an international mobile number, e.g. +919876543210.");
        return;
      }
      if (mode === "login") {
        const result = phoneLogin
          ? await client.auth.signInWithPassword({ phone: normalizedPhone(), password })
          : await client.auth.signInWithPassword({ email: value, password });
        if (result.error) { setMessage(result.error.message); return; }
        window.location.replace("/");
        return;
      }
      const options = { data: { full_name: name.trim() }, ...(phoneLogin ? {} : { emailRedirectTo: window.location.origin + "/auth/callback?next=/" }) };
      const result = phoneLogin
        ? await client.auth.signUp({ phone: normalizedPhone(), password, options })
        : await client.auth.signUp({ email: value, password, options });
      if (result.error) { setMessage(result.error.message); return; }
      if (phoneLogin && result.data.session) { window.location.replace("/"); return; }
      if (phoneLogin) {
        setAwaitingOtp(true);
        setMessage("A verification code has been sent by SMS. Enter it below to activate your account.");
        return;
      }
      if (!result.data.session) {
        setMessage("Account created. Check your email to confirm your address, then sign in.");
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
          {mode === "signup" && !awaitingOtp && <label>Your name<input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="How should we address you?" /></label>}
          <label>{awaitingOtp ? "Mobile verification code" : "Email or mobile number"}<input required autoComplete={awaitingOtp ? "one-time-code" : "username"} inputMode={awaitingOtp ? "numeric" : identifier.startsWith("+") ? "tel" : "email"} value={awaitingOtp ? otp : identifier} onChange={e => awaitingOtp ? setOtp(e.target.value.replace(/\D/g, "").slice(0, 8)) : setIdentifier(e.target.value)} placeholder={awaitingOtp ? "Enter the SMS code" : "you@example.com or +919876543210"} /></label>
          {!awaitingOtp && <label>Password<input required minLength={6} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" /></label>}
          <button className="auth-submit" disabled={busy}>{busy ? "Please wait…" : awaitingOtp ? "Verify mobile number" : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        {message && <p role="status" className="auth-message">{message}</p>}
        {awaitingOtp && <button className="auth-switch" onClick={() => { setAwaitingOtp(false); setOtp(""); setMessage(""); }}>Change mobile number</button>}
        {mode === "login" && !awaitingOtp && <Link className="auth-switch" href="/forgot-password">Forgot password?</Link>}
        {!awaitingOtp && <button className="auth-switch" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); setPassword(""); }}>
          {mode === "login" ? "New to PRYSM? Create account" : "Already have an account? Sign in"}
        </button>}
      </section>
    </main>
  );
}
