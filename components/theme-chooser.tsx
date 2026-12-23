"use client";

import { useEffect, useState } from "react";
import { Check, Moon, Sun, X } from "lucide-react";
import {
  OPEN_CHOOSER_EVENT,
  readTheme,
  saveTheme,
  THEME_VARIANTS,
  type ThemeMode,
  type ThemeVariant,
} from "@/lib/theme";

/**
 * First-run theme introduction for a genuinely new account only. The
 * account's saved choice (workspace sync) decides: once chosen, this never
 * auto-opens again on that account. Reopen anytime via OPEN_CHOOSER_EVENT.
 */
export function ThemeChooser({ firstName, accountChoice, resolved }: {
  firstName: string;
  accountChoice: { variant: ThemeVariant; mode: ThemeMode } | null;
  resolved: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<Record<"ivory" | "sage", ThemeMode>>({ ivory: "light", sage: "light" });
  const [current, setCurrent] = useState<ThemeVariant>("ivory");

  useEffect(() => {
    const { variant, mode } = readTheme();
    setCurrent(accountChoice?.variant ?? variant);
    setPreviewMode({ ivory: accountChoice?.mode ?? mode, sage: accountChoice?.mode ?? mode });
    if (resolved && !accountChoice) setOpen(true);
    if (accountChoice) setOpen(false);
    const reopen = () => {
      const latest = readTheme();
      setCurrent(latest.variant);
      setPreviewMode({ ivory: latest.mode, sage: latest.mode });
      setOpen(true);
    };
    window.addEventListener(OPEN_CHOOSER_EVENT, reopen);
    return () => window.removeEventListener(OPEN_CHOOSER_EVENT, reopen);
  }, [accountChoice, resolved]);

  if (!open) return null;

  const choose = (variant: "ivory" | "sage") => {
    saveTheme(variant, previewMode[variant]);
    setCurrent(variant);
    setOpen(false);
  };

  return (
    <div className="theme-chooser-overlay" role="dialog" aria-modal="true" aria-labelledby="theme-chooser-title">
      <section className="theme-chooser">
        <button
          type="button"
          className="theme-chooser-close"
          aria-label="Decide later"
          onClick={() => setOpen(false)}
        >
          <X size={16} />
        </button>
        <div className="eyebrow">PRYSM · APPEARANCE</div>
        <h2 id="theme-chooser-title">
          Hey {firstName || "there"}, we have two themes.
          <br />
          <span>Which one would you like to use?</span>
        </h2>
        <p className="theme-chooser-sub">
          Both come in light and dark. More soft gradient themes live in Settings. Light and dark are in your account menu.
        </p>
        <div className="theme-chooser-grid">
          {THEME_VARIANTS.filter((v): v is typeof v & { id: "ivory" | "sage" } => v.id === "ivory" || v.id === "sage").map((variant) => {
            const mode = previewMode[variant.id];
            return (
              <article
                key={variant.id}
                className={`theme-preview theme-preview-${variant.id} theme-preview-${mode} ${
                  current === variant.id ? "is-current" : ""
                }`}
              >
                <div className="theme-preview-mock" aria-hidden="true">
                  <div className="theme-preview-rail">
                    <i className="is-active" /><i /><i /><i /><i />
                  </div>
                  <div className="theme-preview-body">
                    <div className="theme-preview-date">SUNDAY, 20 DECEMBER</div>
                    <div className="theme-preview-greeting">Afternoon, {firstName || "Priyansh"}</div>
                    <div className="theme-preview-brief">2 overdue · no events today</div>
                    <div className="theme-preview-cards">
                      <div className="theme-preview-card"><b>Needs you</b><span /><span className="short" /></div>
                      <div className="theme-preview-card"><b>Today&apos;s focus</b><span /><span className="short" /></div>
                    </div>
                    <div className="theme-preview-bar"><i /></div>
                  </div>
                </div>
                <div className="theme-preview-meta">
                  <div>
                    <h3>{variant.name}</h3>
                    <p>{variant.tagline}</p>
                  </div>
                  <div className="theme-preview-mode" role="group" aria-label={`${variant.name} preview mode`}>
                    <button
                      type="button"
                      className={mode === "light" ? "selected" : ""}
                      aria-label="Preview light"
                      onClick={() => setPreviewMode((p) => ({ ...p, [variant.id]: "light" }))}
                    >
                      <Sun size={13} />
                    </button>
                    <button
                      type="button"
                      className={mode === "dark" ? "selected" : ""}
                      aria-label="Preview dark"
                      onClick={() => setPreviewMode((p) => ({ ...p, [variant.id]: "dark" }))}
                    >
                      <Moon size={13} />
                    </button>
                  </div>
                </div>
                <button type="button" className="theme-preview-use" onClick={() => choose(variant.id)}>
                  {current === variant.id ? <><Check size={14} /> Use this theme</> : "Use this theme"}
                </button>
              </article>
            );
          })}
        </div>
        <button type="button" className="theme-chooser-later" onClick={() => setOpen(false)}>
          Decide later
        </button>
      </section>
    </div>
  );
}
