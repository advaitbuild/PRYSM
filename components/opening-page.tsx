"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AuthPanel } from "@/components/auth-panel";

/** Opening page for logged-out visitors at the root.
 *  Ive / Rams direction approved 2027-01-01 ("ye wala accha h abhi
 *  kliye"): less, but better. One focal light — a brass beam meets
 *  a prism point and refracts into three quiet hairlines — then
 *  words. No inner app data, cards or mocks on the public page.
 *  Floating glass header stays while scrolling; Get started lives
 *  only in the header, and the panel opens with only the form that
 *  was clicked. Dark is the approved deep sage-cocoa; light is the
 *  same composition in ivory. */
export function OpeningPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [panelOpen, setPanelOpen] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "signup") setMode("signup");
    if (window.location.hash === "#signin" || params.has("mode") || params.has("error") || params.has("account") || params.has("next")) {
      setPanelOpen(true);
    }
  }, []);
  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPanelOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen]);
  const goToPanel = (next: "login" | "signup") => {
    setMode(next);
    setPanelOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <main className="opening">
      <nav className="opening-nav" aria-label="Opening">
        <div className="opening-nav-links">
          <a href="#features">Features</a>
        </div>
        <span className="opening-wordmark" aria-label="PRYSM">PRYSM</span>
        <div className="opening-nav-actions">
          <button type="button" className="opening-signin" onClick={() => goToPanel("login")}>Sign in</button>
          <button type="button" className="opening-start" onClick={() => goToPanel("signup")}>Get started</button>
        </div>
      </nav>

      <section className="opening-hero">
        <div className={`opening-hero-grid${panelOpen ? " is-auth-open" : ""}`}>
          <div className="opening-copy">
            {/* One beam in, one point, three quiet refractions out */}
            <svg className="opening-light" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMin meet" aria-hidden="true">
              <defs>
                <linearGradient id="opening-beam" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" className="opening-beam-stop" stopOpacity="0" />
                  <stop offset="1" className="opening-beam-stop" stopOpacity=".9" />
                </linearGradient>
                <linearGradient id="opening-sage" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" className="opening-sage-stop" stopOpacity=".75" />
                  <stop offset="1" className="opening-sage-stop" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="opening-brass" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" className="opening-brass-stop" stopOpacity=".8" />
                  <stop offset="1" className="opening-brass-stop" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="opening-rose" x1="1" y1="0" x2="0" y2="1">
                  <stop offset="0" className="opening-rose-stop" stopOpacity=".7" />
                  <stop offset="1" className="opening-rose-stop" stopOpacity="0" />
                </linearGradient>
                <radialGradient id="opening-glow">
                  <stop offset="0" className="opening-glow-stop" stopOpacity=".95" />
                  <stop offset=".35" className="opening-glow-stop" stopOpacity=".38" />
                  <stop offset="1" className="opening-glow-stop" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect x="499.5" y="0" width="1" height="196" fill="url(#opening-beam)" />
              <line x1="500" y1="200" x2="238" y2="300" stroke="url(#opening-sage)" strokeWidth="1" />
              <rect x="499.5" y="200" width="1" height="100" fill="url(#opening-brass)" />
              <line x1="500" y1="200" x2="762" y2="300" stroke="url(#opening-rose)" strokeWidth="1" />
              <circle cx="500" cy="200" r="34" fill="url(#opening-glow)" />
              <circle cx="500" cy="200" r="3.2" className="opening-light-point" />
            </svg>
            <h1>Your whole day,<br />in one <em>quiet</em> place.</h1>
            <p className="opening-support">A personal command centre, reduced to the essential. Nothing more than the day requires.</p>
            <div className="opening-rule" aria-hidden="true" />
          </div>
          {panelOpen && <AuthPanel mode={mode} onClose={() => setPanelOpen(false)} />}
        </div>
      </section>

      <section className="opening-flow" id="features" aria-label="How PRYSM feels">
        <article className="opening-step">
          <div className="opening-step-num">01</div>
          <h3>Begin in <em>clarity</em></h3>
          <p>What matters is clear before anything asks for you.</p>
        </article>
        <article className="opening-step">
          <div className="opening-step-num">02</div>
          <h3>Move without <em>noise</em></h3>
          <p>Nothing shouts. Nothing scatters. Each moment in its place.</p>
        </article>
        <article className="opening-step">
          <div className="opening-step-num">03</div>
          <h3>End in <em>quiet</em></h3>
          <p>The light settles. The day closes clean.</p>
        </article>
      </section>

      <footer className="opening-footer">
        <span className="opening-footer-mark">PRYSM</span>
        <span className="opening-footer-links">
          <Link href="/privacy">Privacy Policy</Link>
          <span aria-hidden="true">&ensp;·&ensp;</span>
          <Link href="/terms">Terms</Link>
        </span>
      </footer>
    </main>
  );
}
