export type SeasonalEdition = "none" | "diwali" | "newyear" | "holi";
export type PremiumPrefs = { ambient: boolean; haptics: boolean; seasonal: "auto" | "off" | SeasonalEdition };
export const PREMIUM_PREFS_KEY = "prysm-premium-prefs";
export const PREMIUM_EVENT = "prysm:premium-prefs";
export const DEFAULT_PREMIUM_PREFS: PremiumPrefs = { ambient: true, haptics: true, seasonal: "auto" };
export function readPremiumPrefs(): PremiumPrefs {
  if (typeof window === "undefined") return DEFAULT_PREMIUM_PREFS;
  try {
    const raw = JSON.parse(window.localStorage.getItem(PREMIUM_PREFS_KEY) ?? "null") as Partial<PremiumPrefs> | null;
    return {
      ambient: raw?.ambient !== false,
      haptics: raw?.haptics !== false,
      seasonal: raw?.seasonal === "off" || raw?.seasonal === "diwali" || raw?.seasonal === "newyear" || raw?.seasonal === "holi" ? raw.seasonal : "auto",
    };
  } catch { return DEFAULT_PREMIUM_PREFS; }
}
export function savePremiumPrefs(prefs: PremiumPrefs) {
  try { window.localStorage.setItem(PREMIUM_PREFS_KEY, JSON.stringify(prefs)); } catch { /* optional */ }
  window.dispatchEvent(new CustomEvent(PREMIUM_EVENT, { detail: prefs }));
}
export type HapticKind = "tick" | "toggle" | "settle" | "delete" | "complete";
const PATTERNS: Record<HapticKind, number | number[]> = { tick: 8, toggle: [8, 30, 8], settle: 14, delete: [18, 40, 18], complete: [10, 35, 16] };
export function haptic(kind: HapticKind = "tick") {
  if (typeof window === "undefined" || !readPremiumPrefs().haptics) return;
  try { navigator.vibrate?.(PATTERNS[kind]); } catch { /* unsupported (incl. iOS Safari) */ }
}
export function ambientPhase(date = new Date()): "morning" | "afternoon" | "evening" | "night" {
  const h = date.getHours();
  return h < 11 ? "morning" : h < 16 ? "afternoon" : h < 20 ? "evening" : "night";
}
/** Restrained date windows. Diwali/Holi move yearly, so use generous festival-season windows. */
export function seasonalForDate(date = new Date()): SeasonalEdition {
  const m = date.getMonth() + 1, d = date.getDate();
  if ((m === 12 && d >= 28) || (m === 1 && d <= 3)) return "newyear";
  if ((m === 10 && d >= 15) || (m === 11 && d <= 10)) return "diwali";
  if (m === 3 && d >= 5 && d <= 22) return "holi";
  return "none";
}
export function resolveSeasonal(prefs: PremiumPrefs, date = new Date()): SeasonalEdition {
  if (prefs.seasonal === "off") return "none";
  if (prefs.seasonal === "auto") return seasonalForDate(date);
  return prefs.seasonal;
}
