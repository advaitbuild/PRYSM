export type RecurringFrequency = "weekly" | "monthly" | "yearly";

function validDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function toDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function addDaysToDateKey(value: string, days: number): string {
  if (!validDateKey(value) || !Number.isFinite(days)) return value;
  const date = new Date(value + "T12:00:00");
  date.setDate(date.getDate() + Math.trunc(days));
  return toDateKey(date);
}

export function advanceRecurringDate(
  value: string,
  frequency: RecurringFrequency,
  after: string,
  targetDay?: number,
): string {
  if (!validDateKey(value) || !validDateKey(after)) return value;
  const date = new Date(value + "T12:00:00");
  const day = targetDay ?? date.getDate();
  if (!Number.isInteger(day) || day < 1 || day > 31) return value;

  for (let guard = 0; guard < 120; guard += 1) {
    if (frequency === "weekly") {
      date.setDate(date.getDate() + 7);
    } else if (frequency === "monthly" || frequency === "yearly") {
      date.setDate(1);
      date.setMonth(date.getMonth() + (frequency === "monthly" ? 1 : 12));
      const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
      date.setDate(Math.min(day, lastDay));
    } else {
      return value;
    }

    const next = toDateKey(date);
    if (next > after) return next;
  }

  return value;
}
