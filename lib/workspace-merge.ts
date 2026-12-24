// Three-way merge for the single-document workspace, so two tabs or devices
// (or offline edits) never silently overwrite each other.
// base = last synced copy, local = this tab, remote = what is in the cloud now.
// Where both sides changed the very same value, local wins.

type Json = unknown;

const isRecord = (v: Json): v is Record<string, Json> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/** Key-order independent: Postgres jsonb does not preserve object key order. */
export function stableStringify(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

const same = (a: Json, b: Json) => stableStringify(a) === stableStringify(b);

function itemKey(item: Json): string | null {
  if (typeof item === "string") return item;
  if (!isRecord(item)) return null;
  const key = item.id ?? item.videoId;
  return typeof key === "string" ? key : null;
}

function mergeLists(base: Json[], local: Json[], remote: Json[]): Json[] | null {
  if (![...base, ...local, ...remote].every((i) => itemKey(i) !== null)) return null;
  const index = (list: Json[]) => new Map(list.map((i) => [itemKey(i)!, i]));
  const b = index(base), l = index(local), r = index(remote);
  const out: Json[] = [];
  for (const item of local) {
    const key = itemKey(item)!;
    if (r.has(key)) out.push(mergeWorkspace(b.get(key), item, r.get(key)));
    // Missing remotely: keep it if new or edited here, drop it if deleted there.
    else if (!b.has(key) || !same(b.get(key), item)) out.push(item);
  }
  for (const item of remote) {
    const key = itemKey(item)!;
    if (l.has(key)) continue;
    if (!b.has(key) || !same(b.get(key), item)) out.push(item);
  }
  return out;
}

export function mergeWorkspace(base: Json, local: Json, remote: Json): Json {
  if (same(local, remote) || same(base, local)) return remote;
  if (same(base, remote)) return local;
  // A value this tab never knew about is not overwritten by a local default.
  if (base === undefined && !Array.isArray(remote) && !isRecord(remote)) return remote ?? local;
  if (Array.isArray(local) && Array.isArray(remote)) {
    return mergeLists(Array.isArray(base) ? base : [], local, remote) ?? local;
  }
  if (isRecord(local) && isRecord(remote)) {
    const from = isRecord(base) ? base : {};
    const out: Record<string, Json> = {};
    for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const value = mergeWorkspace(from[key], local[key], remote[key]);
      if (value !== undefined) out[key] = value;
    }
    return out;
  }
  return local;
}
