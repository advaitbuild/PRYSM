"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function CompleteProfilePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    createClient().auth.getUser().then(({ data, error }) => {
      if (!alive) return;
      if (error || !data.user) {
        router.replace("/login");
        return;
      }
      const existing = data.user.user_metadata?.full_name ?? data.user.user_metadata?.name ?? "";
      if (typeof existing === "string") setName(existing);
    });
    return () => { alive = false; };
  }, [router]);

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    const cleanName = name.trim().replace(/\\s+/g, " ");
    if (cleanName.length < 2) {
      setMessage("Please enter your name (at least 2 characters).");
      return;
    }
    setBusy(true);
    setMessage("");
    const { error } = await createClient().auth.updateUser({ data: { full_name: cleanName } });
    setBusy(false);
    if (error) {
      setMessage("Your name could not be saved. Please try again.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-brand">PRYSM</div>
        <h1>One last thing.</h1>
        <p className="auth-subtitle">Tell us what to call you. Your name is required to finish setting up PRYSM.</p>
        <form className="auth-form" onSubmit={saveProfile}>
          <label>Your name <span className="auth-subtitle">(required)</span><input required minLength={2} maxLength={80} autoComplete="name" autoFocus value={name} onChange={event => setName(event.target.value)} placeholder="Enter your full name" /></label>
          <button className="auth-submit" disabled={busy}>{busy ? "Saving…" : "Continue"}</button>
        </form>
        {message && <p role="status" className="auth-message">{message}</p>}
      </section>
    </main>
  );
}
