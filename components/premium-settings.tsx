"use client";
import { useEffect, useState } from "react";
import { readPremiumPrefs, savePremiumPrefs, type PremiumPrefs } from "@/lib/premium";

/** Ambient light + haptic feel, shown compactly inside the Theme card.
 *  Seasonal editions are not a user setting: they arrive as an update
 *  for everyone at the right time, so nothing seasonal is displayed. */
export function PremiumSettings() {
  const [prefs, setPrefs] = useState<PremiumPrefs>({ ambient: true, haptics: true, seasonal: "auto" });
  useEffect(() => { setPrefs(readPremiumPrefs()); }, []);
  const update = (next: PremiumPrefs) => { setPrefs(next); savePremiumPrefs(next); };
  const row = (label: string, value: boolean, onChange: (v: boolean) => void) => (
    <div className="premium-setting-row">
      <b>{label}</b>
      <button type="button" role="switch" aria-checked={value} aria-label={label}
        className={`gooey-switch ${value ? "is-on" : ""}`} onClick={() => onChange(!value)}><i /></button>
    </div>
  );
  return (
    <div className="theme-premium-rows">
      {row("Ambient light", prefs.ambient, (v) => update({ ...prefs, ambient: v }))}
      {row("Haptic feel", prefs.haptics, (v) => update({ ...prefs, haptics: v }))}
      <div className="premium-monogram-row" aria-hidden="true"><span className="prysm-monogram">P</span><small>Your PRYSM monogram</small></div>
    </div>
  );
}
