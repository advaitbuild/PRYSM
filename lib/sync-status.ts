// Web + phone sync visibility helpers. Pure, unit-tested.
// Own devices only: presence here never describes other people.

export type DeviceKind = "Phone" | "Web";

export function deviceKind(userAgent: string, maxTouchPoints = 0, width = 1440): DeviceKind {
  if (/iPhone|Android.*Mobile|Mobile/i.test(userAgent)) return "Phone";
  if (maxTouchPoints > 0 && width <= 820) return "Phone";
  return "Web";
}

export function formatSyncTime(at: number | null, now = Date.now()): string {
  if (!at) return "";
  const diff = Math.max(0, now - at);
  if (diff < 45_000) return "just now";
  const d = new Date(at);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

const AREA_LABELS: Record<string, string> = {
  tasks: "Tasks", projects: "Projects", notes: "Notes", expenses: "Finance",
  focusSessions: "Focus", goals: "Goals", habits: "Habits", waterEntries: "Water",
  waterTargetMl: "Water", music: "Music", theme: "Theme", people: "People",
  vaultDocuments: "Vault", travelTrips: "Travel",
};

/** Top-level workspace areas that differ from the last synced copy. */
export function changedAreas(base: unknown, latest: unknown, stringify: (v: unknown) => string): string[] {
  if (!base || !latest || typeof base !== "object" || typeof latest !== "object") return [];
  const b = base as Record<string, unknown>;
  const l = latest as Record<string, unknown>;
  const out: string[] = [];
  for (const key of Object.keys(l)) {
    if (stringify(b[key]) !== stringify(l[key])) {
      const label = AREA_LABELS[key];
      if (label && !out.includes(label)) out.push(label);
    }
  }
  return out;
}

export type PresenceEntry = { device: DeviceKind; at: number; nowPlaying?: string };

/** Other own devices seen recently, freshest first. */
export function otherDevices(entries: PresenceEntry[], self: DeviceKind, now = Date.now()): PresenceEntry[] {
  return entries
    .filter((e) => e.device !== self && now - e.at < 90_000)
    .sort((a, b) => b.at - a.at);
}

export function presenceLine(entries: PresenceEntry[], self: DeviceKind, now = Date.now()): string {
  const other = otherDevices(entries, self, now)[0];
  if (!other) return `This device · ${self}`;
  const playing = other.nowPlaying ? ` · playing ${other.nowPlaying}` : "";
  return `${other.device} · active now${playing}`;
}
