"use client";

import Link from "next/link";
import { ArrowUpRight, CalendarDays, ListTodo, MessageCircle, Wallet } from "lucide-react";

/** Opening page for logged-out visitors at the root.
 *  Approved sample proportions: wide floating glass nav spanning the
 *  hero, eyebrow, very large thin headline with "quiet" bold, hero ends
 *  clean with scroll indicator only, constellation
 *  lines across the top. Short Features, Begin, small footer.
 *  No themes section, no big privacy/terms sections. */
export function OpeningPage() {
  return (
    <main className="opening">
      <section className="opening-hero">
        <svg className="opening-constellation" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
          <polyline points="90,150 250,250 360,160 560,300 720,120 900,210 1080,90 1240,190 1380,300" fill="none" />
          <circle cx="90" cy="150" r="3" /><circle cx="250" cy="250" r="2.5" /><circle cx="360" cy="160" r="3" />
          <circle cx="560" cy="300" r="2.5" /><circle cx="720" cy="120" r="3" /><circle cx="900" cy="210" r="2.5" />
          <circle cx="1080" cy="90" r="3" /><circle cx="1240" cy="190" r="2.5" /><circle cx="1380" cy="300" r="3" />
          <circle cx="480" cy="90" r="1.8" /><circle cx="980" cy="320" r="1.8" /><circle cx="160" cy="340" r="1.8" />
        </svg>
        <nav className="opening-nav" aria-label="Opening">
          <div className="opening-nav-links">
            <a href="#features">Features</a>
          </div>
          <span className="opening-wordmark" aria-label="PRYSM">PRYSM</span>
          <div className="opening-nav-actions">
            <Link className="opening-signin" href="/login">Sign in</Link>
            <Link className="opening-start" href="/login?mode=signup">Get started <ArrowUpRight size={15} /></Link>
          </div>
        </nav>
        <div className="opening-copy">
          <p className="opening-eyebrow">A PERSONAL COMMAND CENTRE</p>
          <h1>Your whole day,<br />in one <strong>quiet</strong> place.</h1>
          <p className="opening-support">Tasks, calendar, mail, music, money and chat — gathered into a single calm workspace that stays in step across web and phone.</p>
          <div className="opening-cta">
            <Link className="opening-btn" href="/login?mode=signup">Get started <ArrowUpRight size={16} /></Link>
            <a className="opening-btn opening-btn-ghost" href="#features">See how it works</a>
          </div>
        </div>
        <a className="opening-scroll" href="#features" aria-label="Scroll to features"><i /></a>
      </section>

      <section className="opening-features" id="features">
        <h2>Everything, quietly together.</h2>
        <div className="opening-feature-grid">
          <article><ListTodo size={18} /><b>Tasks &amp; focus</b><p>Your day at a glance, with a calm place to get it done.</p></article>
          <article><CalendarDays size={18} /><b>Calendar &amp; weather</b><p>Your schedule and your exact area, side by side.</p></article>
          <article><Wallet size={18} /><b>Money, clearly</b><p>Expenses and goals without the noise.</p></article>
          <article><MessageCircle size={18} /><b>Private chat</b><p>Only people who already know you can find you. No exploring, no suggestions.</p></article>
        </div>
      </section>

      <section className="opening-begin">
        <h2>Begin quietly.</h2>
        <Link className="opening-btn" href="/login?mode=signup">Get started <ArrowUpRight size={16} /></Link>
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
