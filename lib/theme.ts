export type ThemeVariant = "ivory" | "sage";
export type ThemeMode = "light" | "dark";

export const THEME_MODE_KEY = "prysm-theme"; // legacy key: "light" | "dark"
export const THEME_VARIANT_KEY = "prysm-theme-variant"; // "ivory" | "sage"
export const THEME_CHOSEN_KEY = "prysm-theme-chosen"; // "1" once the user picks
export const THEME_EVENT = "prysm:theme-change";
export const OPEN_CHOOSER_EVENT = "prysm:open-theme-chooser";

export const THEME_VARIANTS: Array<{
  id: ThemeVariant;
  name: string;
  tagline: string;
}> = [
  {
    id: "ivory",
    name: "Ivory Editorial",
    tagline: "Warm ivory, hairline rules, muted plum.",
  },
  {
    id: "sage",
    name: "Ivory Sage & Brass",
    tagline: "Warm ivory, sage and brass, calm and botanical.",
  },
];

export function readTheme(): { variant: ThemeVariant; mode: ThemeMode; chosen: boolean } {
  if (typeof window === "undefined") return { variant: "ivory", mode: "light", chosen: false };
  const variant = window.localStorage.getItem(THEME_VARIANT_KEY) === "sage" ? "sage" : "ivory";
  const mode = window.localStorage.getItem(THEME_MODE_KEY) === "dark" ? "dark" : "light";
  const chosen = window.localStorage.getItem(THEME_CHOSEN_KEY) === "1";
  return { variant, mode, chosen };
}

export function applyTheme(variant: ThemeVariant, mode: ThemeMode) {
  const root = document.documentElement;
  root.dataset.variant = variant;
  root.dataset.theme = mode;
}

export function saveTheme(variant: ThemeVariant, mode: ThemeMode, chosen = true) {
  window.localStorage.setItem(THEME_VARIANT_KEY, variant);
  window.localStorage.setItem(THEME_MODE_KEY, mode);
  if (chosen) window.localStorage.setItem(THEME_CHOSEN_KEY, "1");
  applyTheme(variant, mode);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { variant, mode } }));
}

export type ThemeChoice = { variant: ThemeVariant; mode: ThemeMode; chosenAt: number };

export function sanitizeThemeChoice(value: unknown): ThemeChoice | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Partial<ThemeChoice>;
  if (data.variant !== "ivory" && data.variant !== "sage") return null;
  if (data.mode !== "light" && data.mode !== "dark") return null;
  return {
    variant: data.variant,
    mode: data.mode,
    chosenAt: typeof data.chosenAt === "number" && Number.isFinite(data.chosenAt) ? data.chosenAt : 0,
  };
}

const accountThemeKey = (userId: string) => `prysm-theme-account:${userId}`;

/** Per-account local cache: another account on this browser never inherits it. */
export function readAccountTheme(userId: string): ThemeChoice | null {
  if (typeof window === "undefined" || !userId) return null;
  try { return sanitizeThemeChoice(JSON.parse(window.localStorage.getItem(accountThemeKey(userId)) ?? "null")); }
  catch { return null; }
}

export function saveAccountTheme(userId: string, choice: ThemeChoice) {
  if (typeof window === "undefined" || !userId) return;
  try { window.localStorage.setItem(accountThemeKey(userId), JSON.stringify(choice)); } catch { /* cache optional */ }
}
