export type ThemeVariant = "ivory" | "sage" | "dawn" | "mist" | "rose" | "ocean"
  | "powder" | "midnight" | "graphite"
  | "litchi" | "matcha" | "mango" | "blueberry" | "cocoa";
export const THEME_VARIANT_IDS: ThemeVariant[] = ["ivory", "sage", "dawn", "mist", "rose", "ocean", "powder", "midnight", "graphite", "litchi", "matcha", "mango", "blueberry", "cocoa"];
export const isThemeVariant = (v: unknown): v is ThemeVariant =>
  typeof v === "string" && (THEME_VARIANT_IDS as string[]).includes(v);
export type ThemeMode = "light" | "dark";

export const THEME_MODE_KEY = "prysm-theme"; // legacy key: "light" | "dark"
export const THEME_VARIANT_KEY = "prysm-theme-variant"; // "ivory" | "sage"
export const THEME_CHOSEN_KEY = "prysm-theme-chosen"; // "1" once the user picks
export const THEME_CHOSEN_AT_KEY = "prysm-theme-chosen-at"; // ms epoch of the last local pick
export const THEME_EVENT = "prysm:theme-change";

export type ThemeGroup = "Signature" | "Palette" | "Flavours";
export const THEME_VARIANTS: Array<{
  id: ThemeVariant;
  name: string;
  tagline: string;
  gradient: string;
  group: ThemeGroup;
}> = [
  {
    id: "ivory",
    name: "Ivory Editorial",
    tagline: "Warm ivory, hairline rules, muted plum.",
    gradient: "linear-gradient(135deg,#f7ecd2,#efe3f2)", group: "Signature",
  },
  {
    id: "sage",
    name: "Ivory Sage & Brass",
    tagline: "Warm ivory, sage and brass, calm and botanical.",
    gradient: "linear-gradient(135deg,#eef2dc,#e2ecd2)", group: "Signature",
  },
  { id: "dawn", name: "Soft Dawn", tagline: "Peach light melting into lavender.", gradient: "linear-gradient(135deg,#fde8d7,#f3ddf0 55%,#e3e4fb)", group: "Signature" },
  { id: "mist", name: "Morning Mist", tagline: "Pale blue, mint and quiet grey.", gradient: "linear-gradient(135deg,#e2eef7,#e6f3ec 55%,#eef0f4)", group: "Signature" },
  { id: "rose", name: "Rose Milk", tagline: "Blush pink softened with cream.", gradient: "linear-gradient(135deg,#fbe7e4,#f7e3ee 55%,#f3ead9)", group: "Signature" },
  { id: "ocean", name: "Deep Ocean", tagline: "Teal depths with a soft horizon.", gradient: "linear-gradient(135deg,#dcefe9,#d7e8f2 55%,#e6e2f4)", group: "Signature" },
  { id: "powder", name: "Powder Dawn", tagline: "Powder blue, lavender white, warm peach.", gradient: "linear-gradient(135deg,#cfe4fb,#e6e6fa 55%,#fbe3d3)", group: "Palette" },
  { id: "midnight", name: "Midnight Pearl", tagline: "Deep teal and pearl, softened lime.", gradient: "linear-gradient(135deg,#0b3048,#2c5a63 55%,#dfe8c8)", group: "Palette" },
  { id: "graphite", name: "Graphite Sunshine", tagline: "Deep graphite, cloud white, brass sunshine.", gradient: "linear-gradient(135deg,#1c1c20,#3a3a40 55%,#f2c94c)", group: "Palette" },
  { id: "litchi", name: "Litchi Lime", tagline: "Pale lime softened with cream.", gradient: "linear-gradient(135deg,#f2f7dc,#fbf8ec 55%,#fdeef0)", group: "Flavours" },
  { id: "matcha", name: "Matcha Milk Tea", tagline: "Matcha green folded into pearl milk.", gradient: "linear-gradient(135deg,#e6efdc,#f7f3e8 55%,#eef0e4)", group: "Flavours" },
  { id: "mango", name: "Mango Lassi", tagline: "Golden mango over cool cream.", gradient: "linear-gradient(135deg,#fdeecd,#fff6e0 55%,#fde8d7)", group: "Flavours" },
  { id: "blueberry", name: "Blueberry Smoothie", tagline: "Berry lavender, blended soft.", gradient: "linear-gradient(135deg,#e6e4f7,#f3e9f5 55%,#e2e8fb)", group: "Flavours" },
  { id: "cocoa", name: "Dark Hot Chocolate", tagline: "Deep cocoa warmed with cream.", gradient: "linear-gradient(135deg,#2a1a12,#4a2e1e 55%,#d9b48f)", group: "Flavours" },
];

export function readTheme(): { variant: ThemeVariant; mode: ThemeMode; chosen: boolean; chosenAt: number } {
  if (typeof window === "undefined") return { variant: "ivory", mode: "light", chosen: false, chosenAt: 0 };
  const stored = window.localStorage.getItem(THEME_VARIANT_KEY);
  const variant = isThemeVariant(stored) ? stored : "ivory";
  const mode = window.localStorage.getItem(THEME_MODE_KEY) === "dark" ? "dark" : "light";
  const chosen = window.localStorage.getItem(THEME_CHOSEN_KEY) === "1";
  const chosenAtRaw = Number(window.localStorage.getItem(THEME_CHOSEN_AT_KEY));
  const chosenAt = Number.isFinite(chosenAtRaw) && chosenAtRaw > 0 ? chosenAtRaw : 0;
  return { variant, mode, chosen, chosenAt };
}

export function applyTheme(variant: ThemeVariant, mode: ThemeMode) {
  const root = document.documentElement;
  root.dataset.variant = variant;
  root.dataset.theme = mode;
}

export function saveTheme(variant: ThemeVariant, mode: ThemeMode, chosen = true, chosenAt = Date.now()) {
  window.localStorage.setItem(THEME_VARIANT_KEY, variant);
  window.localStorage.setItem(THEME_MODE_KEY, mode);
  if (chosen) {
    window.localStorage.setItem(THEME_CHOSEN_KEY, "1");
    window.localStorage.setItem(THEME_CHOSEN_AT_KEY, String(chosenAt));
  }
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

/**
 * Which theme wins on load. The newest explicit pick wins, wherever it was
 * made: Settings (local keys), this account's local cache, or the synced
 * workspace payload. Before this, the synced payload always won, so a theme
 * picked in Settings was silently reverted on returning to the main app.
 * A legacy local pick with no timestamp (made in Settings before timestamps
 * existed) counts as the newest pick once, so it is honoured and stamped.
 */
export function resolveThemeChoice(
  saved: ThemeChoice | null,
  cached: ThemeChoice | null,
  local: { variant: ThemeVariant; mode: ThemeMode; chosen: boolean; chosenAt: number },
  existingAccount: boolean,
  now = Date.now(),
): ThemeChoice | null {
  const synced = [saved, cached].filter((c): c is ThemeChoice => c !== null);
  if (existingAccount && local.chosen && local.chosenAt === 0) {
    const newest = synced.reduce<ThemeChoice | null>((a, b) => (a === null || b.chosenAt > a.chosenAt ? b : a), null);
    if (!newest || newest.variant !== local.variant || newest.mode !== local.mode) {
      return { variant: local.variant, mode: local.mode, chosenAt: now };
    }
    return newest;
  }
  const candidates = [...synced];
  if (existingAccount && local.chosen) {
    candidates.push({ variant: local.variant, mode: local.mode, chosenAt: local.chosenAt });
  }
  if (!candidates.length) return null;
  return candidates.reduce((a, b) => (b.chosenAt >= a.chosenAt ? b : a));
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
