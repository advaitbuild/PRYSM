"use client";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Bell, Check, ListTodo, Palette, Plug, X } from "lucide-react";

/* Calm success: quiet brass check draw, no confetti, no sound. */
export function CalmCheck() {
  return (
    <svg className="calm-check" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M8 12.5 L11 15.5 L16 9" />
    </svg>
  );
}

/* Phone bottom-sheet drag handle: drag down to dismiss, spring settle. */
export function SheetHandle({ onDismiss }: { onDismiss: () => void }) {
  const start = useRef<{ y: number; el: HTMLElement | null }>({ y: 0, el: null });
  const down = (e: PointerEvent<HTMLDivElement>) => {
    start.current = { y: e.clientY, el: e.currentTarget.closest(".dialog,.notification-dialog") as HTMLElement | null };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = start.current.el; if (!el) return;
    const dy = Math.max(0, e.clientY - start.current.y);
    el.style.transition = "none"; el.style.transform = `translateY(${dy}px)`;
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const el = start.current.el; if (!el) return;
    const dy = e.clientY - start.current.y;
    el.style.transition = "transform 360ms cubic-bezier(.22,1.12,.36,1)";
    if (dy > 90) { el.style.transform = "translateY(110%)"; window.setTimeout(onDismiss, 180); }
    else el.style.transform = "";
    start.current.el = null;
  };
  return <div className="sheet-handle" role="button" aria-label="Drag down to close" tabIndex={0}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onDismiss(); }}><i /></div>;
}

export type FirstRunStep = { id: string; label: string; detail: string; done: boolean; actionLabel: string; onAction: () => void };
const STEP_ICONS: Record<string, ReactNode> = {
  theme: <Palette size={16} />, task: <ListTodo size={16} />, google: <Plug size={16} />, notifications: <Bell size={16} />,
};

/* Value-first onboarding (3 screens, skip anytime) + first-run checklist.
   Shown only for genuinely new/incomplete accounts; dismissal/completion
   persists per account and never re-asks. */
export function FirstRun({ accountKey, eligible, steps, onAllDone }: {
  accountKey: string; eligible: boolean; steps: FirstRunStep[]; onAllDone: () => void;
}) {
  const storeKey = `prysm-firstrun-${accountKey || "local"}`;
  const [state, setState] = useState<"loading" | "onboarding" | "checklist" | "hidden">("loading");
  const [screen, setScreen] = useState(0);
  useEffect(() => {
    if (!eligible) { setState("hidden"); return; }
    try {
      const saved = window.localStorage.getItem(storeKey);
      if (saved === "done" || saved === "dismissed") { setState("hidden"); return; }
      setState(saved === "onboarded" ? "checklist" : "onboarding");
    } catch { setState("checklist"); }
  }, [eligible, storeKey]);
  const doneCount = steps.filter((s) => s.done).length;
  useEffect(() => {
    if (state === "checklist" && steps.length > 0 && doneCount === steps.length) {
      try { window.localStorage.setItem(storeKey, "done"); } catch { /* ignore */ }
      setState("hidden"); onAllDone();
    }
  }, [state, doneCount, steps.length, storeKey, onAllDone]);
  if (state === "loading" || state === "hidden") return null;
  const finishOnboarding = () => {
    try { window.localStorage.setItem(storeKey, "onboarded"); } catch { /* ignore */ }
    setState("checklist");
  };
  const dismiss = () => {
    try { window.localStorage.setItem(storeKey, "dismissed"); } catch { /* ignore */ }
    setState("hidden");
  };
  if (state === "onboarding") {
    const screens = [
      { title: "Your day, in one place", text: "Tasks, calendar, money and notes — calm, together, nothing shouting." },
      { title: "Chat that stays private", text: "People find you by exact email only. Nothing about you is displayed." },
      { title: "Music that is yours", text: "Your playlists, your queue. No recommendations, ever." },
    ];
    const current = screens[screen];
    return (
      <section className="firstrun-onboarding surface" aria-label="Welcome to PRYSM">
        <div className="eyebrow">WELCOME TO PRYSM</div>
        <h3>{current.title}</h3><p>{current.text}</p>
        <div className="firstrun-dots" aria-hidden="true">{screens.map((_, i) => <i key={i} className={i === screen ? "on" : ""} />)}</div>
        <div className="firstrun-actions">
          <button type="button" className="text-action" onClick={finishOnboarding}>Skip</button>
          <button type="button" className="primary-button" onClick={() => screen < 2 ? setScreen(screen + 1) : finishOnboarding()}>
            {screen < 2 ? "Continue" : "Begin"}
          </button>
        </div>
      </section>
    );
  }
  const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;
  return (
    <section className="firstrun-checklist surface" aria-label="Getting started">
      <div className="firstrun-head">
        <svg className="firstrun-ring" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="16" className="ring-track" />
          <circle cx="20" cy="20" r="16" className="ring-value" strokeDasharray={`${(pct / 100) * 100.5} 100.5`} />
        </svg>
        <div><div className="eyebrow">GETTING STARTED</div><h3>{doneCount} of {steps.length} done</h3></div>
        <button type="button" className="icon-quiet" aria-label="Dismiss getting started" onClick={dismiss}><X size={16} /></button>
      </div>
      <div className="firstrun-steps">
        {steps.map((step) => (
          <div key={step.id} className={`firstrun-step ${step.done ? "is-done" : ""}`}>
            <span className="firstrun-step-icon">{step.done ? <Check size={16} /> : STEP_ICONS[step.id]}</span>
            <span className="firstrun-step-copy"><b>{step.label}</b><small>{step.detail}</small></span>
            {!step.done && <button type="button" className="outline-button" onClick={step.onAction}>{step.actionLabel}</button>}
          </div>
        ))}
      </div>
    </section>
  );
}

/* Settings mini-index with scroll-spy. Desktop rail, phone chip row. */
export function SettingsIndex({ items }: { items: Array<{ id: string; label: string }> }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => { for (const e of entries) if (e.isIntersecting) setActive(e.target.id); },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    for (const item of items) { const el = document.getElementById(item.id); if (el) observer.observe(el); }
    return () => observer.disconnect();
  }, [items]);
  return (
    <nav className="settings-index" aria-label="Settings sections">
      {items.map((item) => (
        <button key={item.id} type="button" className={active === item.id ? "is-active" : ""}
          aria-current={active === item.id ? "true" : undefined}
          onClick={() => document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
          {item.label}
        </button>
      ))}
    </nav>
  );
}
