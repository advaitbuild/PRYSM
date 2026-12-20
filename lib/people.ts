// People & birthdays model + date helpers. Pure, framework-free, unit-tested.

export type Person = {
  id: string;
  name: string;
  /** "MM-DD" so the year can stay unknown. */
  monthDay: string;
  birthYear?: number;
  relation?: string;
  note?: string;
  /** Date key "YYYY-MM-DD" of the last time Priyansh reached out. */
  lastContacted?: string;
};

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function isValidMonthDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  const [month, day] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(2024, month - 1, day));
  return probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

export function sanitizePeople(value: unknown): Person[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (p): p is Person =>
        !!p && typeof p === "object" &&
        typeof (p as Person).id === "string" && (p as Person).id.length > 0 &&
        typeof (p as Person).name === "string" && (p as Person).name.trim().length > 0 &&
        isValidMonthDay((p as Person).monthDay),
    )
    .map((p) => ({
      id: p.id,
      name: p.name.trim().slice(0, 120),
      monthDay: p.monthDay,
      birthYear:
        typeof p.birthYear === "number" && Number.isInteger(p.birthYear) && p.birthYear >= 1900 && p.birthYear <= 2100
          ? p.birthYear
          : undefined,
      relation: typeof p.relation === "string" ? p.relation.slice(0, 80) : undefined,
      note: typeof p.note === "string" ? p.note.slice(0, 500) : undefined,
      lastContacted:
        typeof p.lastContacted === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.lastContacted)
          ? p.lastContacted
          : undefined,
    }))
    .slice(0, 1000);
}

function dateKey(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

/** Next occurrence of a "MM-DD" birthday on/after `fromKey` ("YYYY-MM-DD"). 29 Feb → 28 Feb in non-leap years. */
export function nextBirthdayKey(monthDay: string, fromKey: string): string {
  const [month, day] = monthDay.split("-").map(Number);
  const fromYear = Number(fromKey.slice(0, 4));
  for (const year of [fromYear, fromYear + 1]) {
    const probe = new Date(year, month - 1, day);
    // 29 Feb rolls to 1 Mar in non-leap years; celebrate on 28 Feb instead.
    const occurrence =
      probe.getMonth() === month - 1 ? probe : new Date(year, month - 1, day - 1);
    const key = dateKey(occurrence);
    if (key >= fromKey) return key;
  }
  return fromKey;
}

export function daysUntilBirthday(monthDay: string, fromKey: string): number {
  const next = new Date(nextBirthdayKey(monthDay, fromKey) + "T12:00:00");
  const from = new Date(fromKey + "T12:00:00");
  return Math.round((next.getTime() - from.getTime()) / 86400000);
}

export function birthdayLabel(person: Person, fromKey: string): string {
  const days = daysUntilBirthday(person.monthDay, fromKey);
  const [month, day] = person.monthDay.split("-").map(Number);
  const when = `${day} ${MONTH_NAMES[month - 1]}`;
  const turning =
    person.birthYear !== undefined
      ? ` · turns ${Number(nextBirthdayKey(person.monthDay, fromKey).slice(0, 4)) - person.birthYear}`
      : "";
  if (days === 0) return `Aaj birthday hai · ${when}${turning}`;
  if (days === 1) return `Kal birthday hai · ${when}${turning}`;
  return `${when} · ${days} din baad${turning}`;
}

export function sortedByNextBirthday(people: Person[], fromKey: string): Person[] {
  return [...people].sort(
    (a, b) =>
      daysUntilBirthday(a.monthDay, fromKey) - daysUntilBirthday(b.monthDay, fromKey) ||
      a.name.localeCompare(b.name),
  );
}


/** Occurrence of a "MM-DD" birthday in a specific year. 29 Feb → 28 Feb in non-leap years. */
export function birthdayOccurrenceKey(monthDay: string, year: number): string {
  const [month, day] = monthDay.split("-").map(Number);
  const probe = new Date(year, month - 1, day);
  const occurrence = probe.getMonth() === month - 1 ? probe : new Date(year, month - 1, day - 1);
  return dateKey(occurrence);
}

/** People whose birthday falls on the given date key (any year). */
export function birthdaysOnDate(people: Person[], dateKeyValue: string): Person[] {
  const year = Number(dateKeyValue.slice(0, 4));
  return people.filter((person) => birthdayOccurrenceKey(person.monthDay, year) === dateKeyValue);
}

/** Age the person turns on the given occurrence date, when birth year is known. */
export function turningAge(person: Person, occurrenceKey: string): number | undefined {
  if (person.birthYear === undefined) return undefined;
  const age = Number(occurrenceKey.slice(0, 4)) - person.birthYear;
  return age > 0 ? age : undefined;
}

const BIRTHDAY_WORDS = /\b(birthday|bday|janamdin)\b/i;

/**
 * True when a Google Calendar event looks like the same birthday we already
 * render from local people data (same date + name in the title), so the
 * calendar does not show it twice.
 */
export function isDuplicateGoogleBirthday(
  eventTitle: string,
  eventDateKey: string,
  people: Person[],
): boolean {
  if (!BIRTHDAY_WORDS.test(eventTitle)) return false;
  const title = eventTitle.toLowerCase();
  return birthdaysOnDate(people, eventDateKey).some((person) => {
    const full = person.name.trim().toLowerCase();
    if (full && title.includes(full)) return true;
    // First name match counts when it is distinctive enough (>= 3 chars).
    const first = full.split(/\s+/)[0];
    return first.length >= 3 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(title);
  });
}
