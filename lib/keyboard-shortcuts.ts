// Keyboard shortcuts for PRYSM. Pure logic so it can be unit-tested;
// app/page.tsx owns the actual keydown listener and side effects.

/** Second key of a "g then key" sequence -> view name ("Settings" is a route). */
export const GO_SHORTCUTS: Record<string, string> = {
  o: "Overview",
  t: "Tasks",
  m: "Music",
  p: "Projects",
  c: "Calendar",
  g: "Google Connect",
  r: "Reminders",
  h: "Goals & Habits",
  n: "Notes",
  f: "Finance",
  l: "Financial Planning",
  v: "Document Vault",
  w: "Water",
  z: "Focus",
  s: "Settings",
};

/** View name -> its "g then key" letter, for sidebar hints. */
export const SHORTCUT_FOR_VIEW: Record<string, string> = Object.fromEntries(
  Object.entries(GO_SHORTCUTS).map(([key, view]) => [view, key]),
);

/** How long a leading "g" stays armed, in milliseconds. */
export const GO_SEQUENCE_WINDOW_MS = 1200;

export type ShortcutAction =
  | { type: "navigate"; view: string }
  | { type: "help" }
  | { type: "new-task" }
  | { type: "search" }
  | { type: "pending-go" }
  | null;

/**
 * Resolve one plain key press (no modifiers, not while typing — the caller
 * guards those) into an action. `pendingGoAt` is when "g" was pressed, or 0.
 * Returns the action plus the new pending-"g" timestamp to store.
 */
export function resolveShortcut(
  rawKey: string,
  pendingGoAt: number,
  now: number,
): { action: ShortcutAction; pendingGoAt: number } {
  const key = rawKey.length === 1 ? rawKey.toLowerCase() : rawKey;

  if (pendingGoAt && now - pendingGoAt <= GO_SEQUENCE_WINDOW_MS) {
    const view = GO_SHORTCUTS[key];
    // An unmapped second key simply cancels the sequence.
    return { action: view ? { type: "navigate", view } : null, pendingGoAt: 0 };
  }

  if (key === "g") return { action: { type: "pending-go" }, pendingGoAt: now };
  if (key === "?") return { action: { type: "help" }, pendingGoAt: 0 };
  if (key === "n") return { action: { type: "new-task" }, pendingGoAt: 0 };
  if (key === "/") return { action: { type: "search" }, pendingGoAt: 0 };
  return { action: null, pendingGoAt: 0 };
}

type EditableLike = {
  tagName?: string;
  isContentEditable?: boolean;
  closest?: (selector: string) => unknown;
};

/** True when the event target is a field the user is typing in. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as EditableLike;
  if (el.isContentEditable) return true;
  const tag = (el.tagName ?? "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(el.closest?.('[contenteditable="true"], [contenteditable=""]'));
}

export const SHORTCUT_HELP: Array<{ keys: string; label: string }> = [
  { keys: "⌘ K", label: "Command palette and search" },
  { keys: "/", label: "Search this page" },
  { keys: "n", label: "New task" },
  { keys: "?", label: "Keyboard shortcuts" },
  { keys: "Esc", label: "Close dialog or palette" },
  ...Object.entries(GO_SHORTCUTS).map(([key, view]) => ({
    keys: `g ${key}`,
    label: view,
  })),
];
