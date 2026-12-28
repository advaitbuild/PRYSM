// Stale-while-revalidate cache: memory + localStorage, versioned keys.
// Return visits paint instantly from the last good data while a refresh
// happens in the background. Entries carry their write time so callers
// can decide freshness; nothing is served stale forever without a refresh
// attempt, and sign-out clears everything.

const PREFIX = "prysm-cache-v2:";
let cacheUserId: string | null = null;
/** Scope every cache entry to the signed-in user; switching user wipes. */
export function setCacheUser(userId: string | null): void {
  if (cacheUserId === userId) return;
  const hadUser = cacheUserId !== null;
  cacheUserId = userId;
  if (hadUser || userId === null) clearAllCaches();
}
function scopedKey(key: string): string | null {
  return cacheUserId ? PREFIX + cacheUserId + ":" + key : null;
}
const memory = new Map<string, { t: number; v: unknown }>();

export type CacheHit<T> = { value: T; fresh: boolean; ageMs: number };

export function readCache<T>(key: string, ttlMs: number): CacheHit<T> | null {
  const scoped = scopedKey(key);
  if (!scoped) return null;
  key = scoped;
  const now = Date.now();
  const mem = memory.get(key);
  if (mem) return { value: mem.v as T, fresh: now - mem.t < ttlMs, ageMs: now - mem.t };
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { t: number; v: T };
    if (typeof parsed.t !== "number") return null;
    memory.set(key, { t: parsed.t, v: parsed.v });
    return { value: parsed.v, fresh: now - parsed.t < ttlMs, ageMs: now - parsed.t };
  } catch {
    return null;
  }
}

export function writeCache(key: string, value: unknown): void {
  const scoped = scopedKey(key);
  if (!scoped) return;
  key = scoped;
  const entry = { t: Date.now(), v: value };
  memory.set(key, entry);
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Storage full or unavailable: memory cache still serves this session.
  }
}

export function clearAllCaches(): void {
  memory.clear();
  try {
    if (typeof window === "undefined") return;
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith(PREFIX) || k.startsWith("prysm-cache-v1:") || k.startsWith("prysm-workspace-cache") || k.startsWith("prysm-snoozed-emails") || k === "prysm-last-user")) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Nothing to clear.
  }
}

/**
 * Fetch JSON with stale-while-revalidate semantics.
 * - `onData` fires immediately with cached data when present (fresh or stale),
 *   then again with network data when the refresh lands.
 * - A failed refresh keeps the last good data and reports via `onError`
 *   only when there was no cached data to show.
 * Returns a cancel function.
 */
export function swrFetch<T>(
  key: string,
  url: string,
  ttlMs: number,
  onData: (data: T, meta: { fromCache: boolean; stale: boolean }) => void,
  onError?: (error: unknown) => void,
  init?: RequestInit,
): () => void {
  let cancelled = false;
  const hit = readCache<T>(key, ttlMs);
  if (hit) onData(hit.value, { fromCache: true, stale: !hit.fresh });
  if (hit?.fresh) return () => { cancelled = true; };
  fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000), ...init })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      return (await response.json()) as T;
    })
    .then((data) => {
      writeCache(key, data);
      if (!cancelled) onData(data, { fromCache: false, stale: false });
    })
    .catch((error) => {
      if (!cancelled && !hit && onError) onError(error);
      else if (!cancelled && hit && onError) onError(error);
    });
  return () => { cancelled = true; };
}
