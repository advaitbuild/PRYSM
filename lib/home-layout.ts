// Home layout preferences, shared by the Overview (rendering) and
// Settings → Home layout (customize controls). One storage key, one shape,
// so the two surfaces can never diverge.

export const HOME_LAYOUT_KEY = "prysm-home-layout";

export const HOME_WIDGET_IDS = ["google", "stats", "focus", "schedule", "life"] as const;
export type HomeWidgetId = (typeof HOME_WIDGET_IDS)[number];

/** The fixed morning-plan arrangement. */
export const DEFAULT_HOME_ORDER: string[] = ["focus", "stats", "google", "schedule", "life"];

export const HOME_WIDGET_LABELS: Record<string, string> = {
  google: "Google & Needs you",
  stats: "Stats & hydration",
  focus: "Today's focus & projects",
  schedule: "Schedule, reminders & notes",
  life: "Money, habits & focus",
};

// Orders saved by the retired Din/Raat home modes; reset to the morning order.
const STALE_MODE_ORDERS = [
  // Previous default (Google above the day's focus); migrate to focus-first.
  ["google", "focus", "stats", "schedule", "life"],
  ["focus", "google", "stats", "life", "schedule"],
  ["schedule", "life", "focus", "stats", "google"],
];

export type HomeLayout = { order: string[]; hidden: string[] };

export function normalizeHomeLayout(value: unknown): HomeLayout {
  const known = HOME_WIDGET_IDS as readonly string[];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { order: [...DEFAULT_HOME_ORDER], hidden: [] };
  }
  const layout = value as { order?: unknown; hidden?: unknown };
  const rawOrder = Array.isArray(layout.order)
    ? layout.order.filter((x): x is string => typeof x === "string" && known.includes(x))
    : [];
  const isStaleModeOrder = rawOrder.length === known.length &&
    STALE_MODE_ORDERS.some((order) => order.every((x, i) => rawOrder[i] === x));
  const order = rawOrder.length && !isStaleModeOrder
    ? [...rawOrder, ...known.filter((x) => !rawOrder.includes(x))]
    : [...DEFAULT_HOME_ORDER];
  const hidden = Array.isArray(layout.hidden)
    ? layout.hidden.filter((x): x is string => typeof x === "string" && known.includes(x))
    : [];
  return { order, hidden };
}

export function readHomeLayout(): HomeLayout {
  try {
    window.localStorage.removeItem("prysm-home-mode"); // retired Subah/Din/Raat modes
    return normalizeHomeLayout(JSON.parse(window.localStorage.getItem(HOME_LAYOUT_KEY) || "null"));
  } catch {
    return { order: [...DEFAULT_HOME_ORDER], hidden: [] };
  }
}

export function saveHomeLayout(layout: HomeLayout): void {
  try {
    window.localStorage.setItem(HOME_LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    /* session only */
  }
}
