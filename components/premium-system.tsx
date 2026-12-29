"use client";
import { useEffect, useRef, useState } from "react";
import { ambientPhase, haptic, PREMIUM_EVENT, readPremiumPrefs, resolveSeasonal, type PremiumPrefs } from "@/lib/premium";

/** Global premium layer: ambient light, seasonal edition, header shrink,
 *  scroll reveal, subtle parallax, pull-to-refresh constellation (phone),
 *  long-press preview for notes/chat, haptic ticks. No sound anywhere. */
export default function PremiumSystem() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const pullRef = useRef<{ y: number; active: boolean }>({ y: 0, active: false });

  useEffect(() => {
    const root = document.documentElement;
    const apply = (prefs: PremiumPrefs) => {
      root.dataset.ambient = prefs.ambient ? ambientPhase() : "off";
      root.dataset.seasonal = resolveSeasonal(prefs);
    };
    apply(readPremiumPrefs());
    const onPrefs = (e: Event) => apply((e as CustomEvent<PremiumPrefs>).detail);
    window.addEventListener(PREMIUM_EVENT, onPrefs);
    const clock = window.setInterval(() => apply(readPremiumPrefs()), 5 * 60 * 1000);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onScroll = () => {
      root.classList.toggle("is-scrolled", window.scrollY > 24);
      if (!reduced && window.innerWidth > 860) {
        root.style.setProperty("--parallax-y", `${Math.min(14, window.scrollY * 0.03)}px`);
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    // Scroll reveal for surfaces entering the viewport.
    const io = reduced ? null : new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-revealed"); io?.unobserve(en.target); } });
    }, { threshold: 0.06 });
    const scan = () => { document.querySelectorAll(".page-content .surface:not(.is-revealed)").forEach((el) => io?.observe(el)); window.setTimeout(() => document.querySelectorAll(".page-content .surface:not(.is-revealed)").forEach((el) => el.classList.add("is-revealed")), 1400); };
    scan();
    const mo = new MutationObserver(() => scan());
    mo.observe(document.body, { childList: true, subtree: true });

    // Haptic tick on primary actions / toggles / task checks.
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest(".task-check")) haptic("complete");
      else if (t.closest(".primary-button,[role='switch'],.mobile-bottom-bar button")) haptic("tick");
    };
    document.addEventListener("click", onClick);

    // Long-press preview: notes and chat bubbles lift with a calm backdrop.
    let timer = 0;
    const pressStart = (e: PointerEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>(".note-row,.note-card,.chat-bubble,.message-bubble");
      if (!el) return;
      const text = el.innerText.trim();
      if (!text) return;
      timer = window.setTimeout(() => { haptic("settle"); setPreview(text.slice(0, 600)); }, 480);
    };
    const pressEnd = () => window.clearTimeout(timer);
    document.addEventListener("pointerdown", pressStart);
    document.addEventListener("pointerup", pressEnd);
    document.addEventListener("pointercancel", pressEnd);
    document.addEventListener("pointermove", pressEnd);

    return () => {
      window.removeEventListener(PREMIUM_EVENT, onPrefs);
      window.clearInterval(clock);
      window.removeEventListener("scroll", onScroll);
      io?.disconnect(); mo.disconnect();
      document.removeEventListener("click", onClick);
      document.removeEventListener("pointerdown", pressStart);
      document.removeEventListener("pointerup", pressEnd);
      document.removeEventListener("pointercancel", pressEnd);
      document.removeEventListener("pointermove", pressEnd);
    };
  }, []);

  // Expensive micro-interactions: magnetic buttons, velocity tilt,
  // origin-aware menus, button-to-progress, hold-to-confirm. No sound.
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(pointer: fine)").matches;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (reduced || !fine) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        document.querySelectorAll<HTMLElement>(".primary-button,.top-add").forEach((el) => {
          const r = el.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
          const near = Math.abs(dx) < 90 && Math.abs(dy) < 60;
          el.style.setProperty("--mag-x", near ? `${Math.max(-4, Math.min(4, dx * 0.06))}px` : "0px");
          el.style.setProperty("--mag-y", near ? `${Math.max(-3, Math.min(3, dy * 0.06))}px` : "0px");
        });
      });
    };
    let lastY = window.scrollY, lastT = performance.now(), tiltTimer = 0;
    const onScrollTilt = () => {
      if (reduced) return;
      const now = performance.now(), dt = Math.max(16, now - lastT);
      const v = (window.scrollY - lastY) / dt; lastY = window.scrollY; lastT = now;
      const tilt = Math.max(-1.2, Math.min(1.2, v * -0.9));
      document.documentElement.style.setProperty("--tilt", `${tilt}deg`);
      window.clearTimeout(tiltTimer);
      tiltTimer = window.setTimeout(() => document.documentElement.style.setProperty("--tilt", "0deg"), 140);
    };
    const onDown = (e: PointerEvent) => {
      const trigger = (e.target as HTMLElement).closest<HTMLElement>("button,[role='button']");
      if (trigger) {
        const r = trigger.getBoundingClientRect();
        document.documentElement.style.setProperty("--menu-origin",
          `${r.left + r.width / 2 > window.innerWidth / 2 ? "right" : "left"} ${r.top > window.innerHeight / 2 ? "bottom" : "top"}`);
      }
      const danger = (e.target as HTMLElement).closest<HTMLElement>(".settings-delete-trigger");
      if (!danger || reduced) return;
      danger.classList.add("is-holding");
      const start = performance.now();
      const tick = () => {
        const p = Math.min(1, (performance.now() - start) / 650);
        danger.style.setProperty("--hold", String(p));
        if (p < 1 && danger.classList.contains("is-holding")) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const onUp = () => document.querySelectorAll<HTMLElement>(".is-holding").forEach((el) => {
      el.classList.remove("is-holding"); el.style.setProperty("--hold", "0");
    });
    const scanProgress = () => document.querySelectorAll<HTMLButtonElement>("button[disabled]").forEach((b) => {
      b.classList.toggle("is-progress", /saving|importing|loading|working/i.test(b.textContent || ""));
    });
    const mo2 = new MutationObserver(scanProgress); scanProgress();
    mo2.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    document.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScrollTilt, { passive: true });
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    return () => { cancelAnimationFrame(raf); mo2.disconnect();
      document.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScrollTilt);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp); };
  }, []);

  // Pull-to-refresh constellation on phone home (top of page only).
  useEffect(() => {
    const start = (e: TouchEvent) => {
      if (window.innerWidth > 860 || window.scrollY > 2 || refreshing) return;
      pullRef.current = { y: e.touches[0].clientY, active: true };
    };
    const move = (e: TouchEvent) => {
      if (!pullRef.current.active) return;
      const dy = e.touches[0].clientY - pullRef.current.y;
      if (dy > 0) setPull(Math.min(96, dy * 0.55));
    };
    const end = () => {
      if (!pullRef.current.active) return;
      pullRef.current.active = false;
      if (pull > 62) {
        setRefreshing(true); haptic("settle");
        window.setTimeout(() => { setRefreshing(false); setPull(0); window.dispatchEvent(new CustomEvent("prysm:pull-refresh")); }, 900);
      } else setPull(0);
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchend", end);
    return () => { document.removeEventListener("touchstart", start); document.removeEventListener("touchmove", move); document.removeEventListener("touchend", end); };
  }, [pull, refreshing]);

  const stars = [[18, 30], [34, 16], [50, 26], [66, 14], [82, 30], [42, 42], [60, 44]];
  return (
    <>
      <div className="ambient-veil" aria-hidden="true" />
      <div className="seasonal-veil" aria-hidden="true" />
      {(pull > 4 || refreshing) && (
        <div className={`pull-constellation ${refreshing ? "is-refreshing" : ""}`} style={{ height: refreshing ? 72 : pull }} aria-hidden="true">
          <svg viewBox="0 0 100 56" width="96" height="54">
            <polyline points={stars.map((s) => s.join(",")).join(" ")} fill="none" stroke="var(--brass)" strokeWidth="0.7" opacity={Math.min(1, pull / 60)} />
            {stars.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={refreshing ? 2.1 : 1.4} fill="var(--brass)" className="pull-star" style={{ animationDelay: `${i * 90}ms` }} />)}
          </svg>
        </div>
      )}
      {preview && (
        <div className="longpress-backdrop" role="dialog" aria-label="Preview" onClick={() => setPreview(null)}>
          <div className="longpress-card" onClick={(e) => e.stopPropagation()}>{preview}</div>
        </div>
      )}
    </>
  );
}
