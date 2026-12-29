"use client";

import { useEffect, useState } from "react";
import { Check, Moon, Palette, Sun } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { readTheme, saveAccountTheme, saveTheme, THEME_EVENT, THEME_VARIANTS, type ThemeMode, type ThemeVariant } from "@/lib/theme";

/** Colour / soft-gradient themes live here in Settings only.
 *  The account menu keeps just light / dark.
 *  A pick here is written to the local keys, this account's local cache and
 *  the synced workspace payload, so the whole app (every screen and device)
 *  reflects it and it is never reverted by an older synced choice. */
export function ThemeSettings() {
  const [variant, setVariant] = useState<ThemeVariant>("ivory");
  const [mode, setMode] = useState<ThemeMode>("light");

  useEffect(() => {
    const sync = () => { const t = readTheme(); setVariant(t.variant); setMode(t.mode); };
    sync();
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);

  const pick = (nextVariant: ThemeVariant, nextMode: ThemeMode) => {
    const chosenAt = Date.now();
    saveTheme(nextVariant, nextMode, true, chosenAt);
    void persistThemeChoice(nextVariant, nextMode, chosenAt);
  };

  return (
    <section className="settings-card theme-settings">
      <div className="settings-card-head">
        <div className="settings-icon"><Palette size={18} /></div>
        <div>
          <b>Theme</b>
          <p>Soft colour gradients for the whole app. Light and dark stay in your account menu.</p>
        </div>
        <div className="theme-mode-toggle" role="radiogroup" aria-label="Light or dark">
          <button type="button" role="radio" aria-checked={mode === "light"}
            className={mode === "light" ? "is-active" : ""}
            onClick={() => pick(variant, "light")}><Sun size={14} /> Light</button>
          <button type="button" role="radio" aria-checked={mode === "dark"}
            className={mode === "dark" ? "is-active" : ""}
            onClick={() => pick(variant, "dark")}><Moon size={14} /> Dark</button>
        </div>
      </div>
      {(["Signature", "Palette", "Flavours"] as const).map(group => (
        <div key={group}>
          <div className="theme-group-label">{group}</div>
          <div className="theme-gradient-grid" role="radiogroup" aria-label={`${group} colour themes`}>
        {THEME_VARIANTS.filter(v => v.group === group).map(v => (
          <button key={v.id} type="button" role="radio" aria-checked={variant === v.id}
            className={`theme-gradient-card ${variant === v.id ? "is-active" : ""}`}
            onClick={() => pick(v.id, mode)}>
            <span className="theme-gradient-swatch" style={{ background: v.gradient }} aria-hidden="true">
              {variant === v.id && <Check size={16} />}
            </span>
            <b>{v.name}</b>
            <small>{v.tagline}</small>
          </button>
        ))}
          </div>
        </div>
      ))}
    </section>
  );
}

async function persistThemeChoice(variant: ThemeVariant, mode: ThemeMode, chosenAt: number) {
  try {
    const client = createClient();
    const { data } = await client.auth.getSession();
    const userId = data.session?.user?.id;
    if (!userId) return;
    saveAccountTheme(userId, { variant, mode, chosenAt });
    // Update only the theme field of the synced workspace, guarded by the
    // row version we read; retry once if another tab saved in between.
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data: row, error } = await client
        .from("workspace_state")
        .select("payload,updated_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (error || !row) return;
      const payload = row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
        ? { ...(row.payload as Record<string, unknown>), theme: { variant, mode, chosenAt } }
        : { theme: { variant, mode, chosenAt } };
      const { data: updated, error: updateError } = await client
        .from("workspace_state")
        .update({ payload, updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("updated_at", row.updated_at)
        .select("updated_at");
      if (!updateError && updated?.length) return;
      if (updateError) return;
    }
  } catch { /* local pick already applied; sync retries on next main-app load */ }
}
