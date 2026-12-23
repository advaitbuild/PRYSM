"use client";

import { useEffect, useState } from "react";
import { Check, Moon, Palette, Sun } from "lucide-react";
import { readTheme, saveTheme, THEME_EVENT, THEME_VARIANTS, type ThemeMode, type ThemeVariant } from "@/lib/theme";

/** Colour / soft-gradient themes live here in Settings only.
 *  The account menu keeps just light / dark. */
export function ThemeSettings() {
  const [variant, setVariant] = useState<ThemeVariant>("ivory");
  const [mode, setMode] = useState<ThemeMode>("light");

  useEffect(() => {
    const sync = () => { const t = readTheme(); setVariant(t.variant); setMode(t.mode); };
    sync();
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);

  return (
    <section className="settings-card theme-settings">
      <div className="settings-card-head">
        <div className="settings-icon"><Palette size={19} /></div>
        <div>
          <b>Theme</b>
          <p>Soft colour gradients for the whole app. Light and dark stay in your account menu.</p>
        </div>
        <div className="theme-mode-toggle" role="radiogroup" aria-label="Light or dark">
          <button type="button" role="radio" aria-checked={mode === "light"}
            className={mode === "light" ? "is-active" : ""}
            onClick={() => saveTheme(variant, "light")}><Sun size={14} /> Light</button>
          <button type="button" role="radio" aria-checked={mode === "dark"}
            className={mode === "dark" ? "is-active" : ""}
            onClick={() => saveTheme(variant, "dark")}><Moon size={14} /> Dark</button>
        </div>
      </div>
      <div className="theme-gradient-grid" role="radiogroup" aria-label="Colour theme">
        {THEME_VARIANTS.map(v => (
          <button key={v.id} type="button" role="radio" aria-checked={variant === v.id}
            className={`theme-gradient-card ${variant === v.id ? "is-active" : ""}`}
            onClick={() => saveTheme(v.id, mode)}>
            <span className="theme-gradient-swatch" style={{ background: v.gradient }} aria-hidden="true">
              {variant === v.id && <Check size={16} />}
            </span>
            <b>{v.name}</b>
            <small>{v.tagline}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
