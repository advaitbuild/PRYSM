"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, ListTodo, MessageCircle, Wallet } from "lucide-react";
import { AuthPanel } from "@/components/auth-panel";

/** Opening page for logged-out visitors at the root.
 *  Floating glass header stays while scrolling; sign-in / create
 *  account lives in the hero's right side — no separate login page,
 *  no repeated Get started buttons. */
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
          <button type="button" className="opening-start" onClick={() => goToPanel("signup")}>Get started <ArrowUpRight size={15} /></button>
        </div>
      </nav>
      <section className="opening-hero">
        <svg className="opening-constellation" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
          <polyline points="90,150 250,250 360,160 560,300 720,120 900,210 1080,90 1240,190 1380,300" fill="none" />
          <circle cx="90" cy="150" r="3" /><circle cx="250" cy="250" r="2.5" /><circle cx="360" cy="160" r="3" />
          <circle cx="560" cy="300" r="2.5" /><circle cx="720" cy="120" r="3" /><circle cx="900" cy="210" r="2.5" />
          <circle cx="1080" cy="90" r="3" /><circle cx="1240" cy="190" r="2.5" /><circle cx="1380" cy="300" r="3" />
          <circle cx="480" cy="90" r="1.8" /><circle cx="980" cy="320" r="1.8" /><circle cx="160" cy="340" r="1.8" />
        </svg>
        <div className={`opening-hero-grid${panelOpen ? " is-auth-open" : ""}`}>
          <div className="opening-copy">
            <p className="opening-eyebrow">A PERSONAL COMMAND CENTRE</p>
            <h1>Your whole day,<br />in one <strong>quiet</strong> place.</h1>
            <p className="opening-support">Tasks, calendar, mail, music, money and chat — gathered into a single calm workspace that stays in step across web and phone.</p>
          </div>
          {panelOpen && <AuthPanel mode={mode} onClose={() => setPanelOpen(false)} />}
        </div>
        <a className="opening-scroll" href="#features" aria-label="Scroll to features"><i /></a>
      </section>

      <section className="opening-features" id="features">
        <h2>Everything, quietly together.</h2>
        <div className="opening-feature-grid">
          <article><ListTodo size={20} /><b>Tasks &amp; focus</b><p>Your day, calmly in hand.</p></article>
          <article><CalendarDays size={20} /><b>Calendar &amp; weather</b><p>Schedule and weather, side by side.</p></article>
          <article><Wallet size={20} /><b>Money, clearly</b><p>Expenses and goals, without noise.</p></article>
          <article><MessageCircle size={20} /><b>Private chat</b><p>Only people who know you.</p></article>
        </div>
      </section>

      <footer className="opening-footer">
        <span>PRYSM</span>
        <span aria-hidden="true">·</span>
        <Link href="/privacy">Privacy Policy</Link>
        <span aria-hidden="true">·</span>
        <Link href="/terms">Terms</Link>
      </footer>
    </main>
  );
}
