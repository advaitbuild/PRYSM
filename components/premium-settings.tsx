"use client";
import { useEffect, useState } from "react";
import { readPremiumPrefs, savePremiumPrefs, type PremiumPrefs } from "@/lib/premium";

export function PremiumSettings() {
  const [prefs, setPrefs] = useState<PremiumPrefs>({ ambient: true, haptics: true, seasonal: "auto" });
  useEffect(() => { setPrefs(readPremiumPrefs()); }, []);
  const update = (next: PremiumPrefs) => { setPrefs(next); savePremiumPrefs(next); };
  const row = (label: string, detail: string, value: boolean, onChange: (v: boolean) => void) => (
    <div className="premium-setting-row">
      <div><b>{label}</b><small>{detail}</small></div>
      <button type="button" role="switch" aria-checked={value} aria-label={label}
        className={`gooey-switch ${value ? "is-on" : ""}`} onClick={() => onChange(!value)}><i /></button>
    </div>
  );
  return (
    <section className="surface premium-settings" aria-label="Premium touches">
      <div className="eyebrow">PREMIUM TOUCHES</div>
      <h3>Light, feel and season</h3>
      <div className="premium-monogram-row" aria-hidden="true"><span className="prysm-monogram">P</span><small>Your PRYSM monogram</small></div>
      {row("Ambient light", "The background light follows the time of day, inside your chosen theme.", prefs.ambient, (v) => update({ ...prefs, ambient: v }))}
      {row("Haptic feel", "A soft tick on complete, toggle and settle. Some phones, including iPhone Safari, cannot vibrate from the web.", prefs.haptics, (v) => update({ ...prefs, haptics: v }))}
      <div className="premium-setting-row">
        <div><b>Seasonal edition</b><small>A restrained Diwali, New Year or Holi light on the right days.</small></div>
        <div className="seasonal-picker" role="radiogroup" aria-label="Seasonal edition">
          {(["auto", "off", "diwali", "newyear", "holi"] as const).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={prefs.seasonal === s}
              className={prefs.seasonal === s ? "is-active" : ""} onClick={() => update({ ...prefs, seasonal: s })}>
              {s === "auto" ? "Auto" : s === "off" ? "Off" : s === "newyear" ? "New Year" : s[0].toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
