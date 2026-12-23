"use client";

import { useEffect } from "react";

/* Last-resort recovery: instead of Next's bare "Application error" screen,
   offer a way back home or a clean retry. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("PRYSM page error:", error);
  }, [error]);

  return (
    <main className="auth-shell">
      <section className="auth-card" role="alert">
        <div className="auth-brand">PRYSM</div>
        <h1>Something hit a snag.</h1>
        <p className="auth-subtitle">Your space is safe. Head home, or try this page once more.</p>
        <button type="button" className="auth-submit" onClick={() => window.location.replace("/")}>
          Go to home
        </button>
        <button
          type="button"
          className="auth-submit"
          style={{ marginTop: 10, background: "transparent", color: "inherit", border: "1px solid currentColor" }}
          onClick={reset}
        >
          Try again
        </button>
      </section>
    </main>
  );
}
