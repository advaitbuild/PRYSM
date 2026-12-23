export type ThemeVariant = "ivory" | "sage" | "dawn" | "mist" | "rose" | "ocean";
export const THEME_VARIANT_IDS: ThemeVariant[] = ["ivory", "sage", "dawn", "mist", "rose", "ocean"];
export const isThemeVariant = (v: unknown): v is ThemeVariant =>
  typeof v === "string" && (THEME_VARIANT_IDS as string[]).includes(v);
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
  gradient: string;
}> = [
  {
    id: "ivory",
    name: "Ivory Editorial",
    tagline: "Warm ivory, hairline rules, muted plum.",
    gradient: "linear-gradient(135deg,#f7ecd2,#efe3f2)",
  },
  {
    id: "sage",
    name: "Ivory Sage & Brass",
    tagline: "Warm ivory, sage and brass, calm and botanical.",
    gradient: "linear-gradient(135deg,#eef2dc,#e2ecd2)",
  },
  { id: "dawn", name: "Soft Dawn", tagline: "Peach light melting into lavender.", gradient: "linear-gradient(135deg,#fde8d7,#f3ddf0 55%,#e3e4fb)" },
  { id: "mist", name: "Morning Mist", tagline: "Pale blue, mint and quiet grey.", gradient: "linear-gradient(135deg,#e2eef7,#e6f3ec 55%,#eef0f4)" },
  { id: "rose", name: "Rose Milk", tagline: "Blush pink softened with cream.", gradient: "linear-gradient(135deg,#fbe7e4,#f7e3ee 55%,#f3ead9)" },
  { id: "ocean", name: "Deep Ocean", tagline: "Teal depths with a soft horizon.", gradient: "linear-gradient(135deg,#dcefe9,#d7e8f2 55%,#e6e2f4)" },
];

export function readTheme(): { variant: ThemeVariant; mode: ThemeMode; chosen: boolean } {
  if (typeof window === "undefined") return { variant: "ivory", mode: "light", chosen: false };
  const stored = window.localStorage.getItem(THEME_VARIANT_KEY);
  const variant = isThemeVariant(stored) ? stored : "ivory";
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
  if (!isThemeVariant(data.variant)) return null;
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
