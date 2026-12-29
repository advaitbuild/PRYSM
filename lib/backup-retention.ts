/** Restore-point retention: daily points for the last 7 days, then one
 *  weekly copy (latest that week) for up to 12 weeks. Never keeps
 *  fewer than the newest point. Rows must be newest-first. */
export function backupIdsToPrune(rows: { id: string; created_at: string }[], now = Date.now()): string[] {
  const DAY = 24 * 60 * 60 * 1000;
  const seenWeeks = new Set<number>();
  const prune: string[] = [];
  let kept = 0;
  for (const row of rows) {
    const at = Date.parse(row.created_at);
    const age = now - at;
    let keep = false;
    if (kept === 0) keep = true;
    else if (age <= 7 * DAY) keep = true;
    else if (age <= 84 * DAY) {
      const week = Math.floor(at / (7 * DAY));
      if (!seenWeeks.has(week)) { seenWeeks.add(week); keep = true; }
    }
    if (keep && kept < 40) kept += 1;
    else prune.push(row.id);
  }
  return prune;
}

/** Latest restore point per day for the last 7 days, newest first. */
export function lastSevenDays<T extends { created_at: string }>(rows: T[], now = Date.now()): T[] {
  const DAY = 24 * 60 * 60 * 1000;
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    const at = new Date(row.created_at);
    if (now - at.getTime() > 7 * DAY) continue;
    const day = at.toDateString();
    if (seen.has(day)) continue;
    seen.add(day);
    out.push(row);
  }
  return out.slice(0, 7);
}
