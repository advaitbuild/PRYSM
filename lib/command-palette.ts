// Command palette parsing: turn typed text into an executable PRYSM action.
// Pure and framework-free so it can be unit-tested. English + Hinglish keywords.

export type ParsedCommand =
  | { kind: "expense"; amount: number; note: string; label: string }
  | { kind: "task"; title: string; dueOffsetDays: number | null; dueTime?: string; label: string }
  | { kind: "note"; title: string; label: string }
  | { kind: "water"; amountMl: number; label: string }
  | { kind: "focus"; minutes: number; label: string }
  | { kind: "theme-variant"; variant: "ivory" | "sage"; label: string }
  | { kind: "theme-mode"; mode: "light" | "dark"; label: string }
  | { kind: "theme-toggle-variant"; label: string }
  | { kind: "theme-chooser"; label: string }
  | { kind: "navigate"; view: string; label: string }
  | { kind: "birthday"; name: string; monthDay: string; birthYear?: number; label: string }
  | { kind: "music-search"; query: string; label: string }
  | { kind: "music-import"; input: string; label: string }
  | { kind: "music-stop"; label: string };

export const COMMAND_HINTS = [
  "expense 500 coffee",
  "expense 200 petrol",
  "task call Vaibhav tomorrow",
  "note plan for tomorrow",
  "water 250",
  "focus 25",
  "theme dark · theme light",
  "go finance",
  "music arijit singh",
  "music lofi · music import <link> · music stop",
];

const SECTION_ALIASES: Record<string, string> = {
  overview: "Overview", home: "Overview", dashboard: "Overview",
  tasks: "Tasks", task: "Tasks", todo: "Tasks", todos: "Tasks",
  projects: "Projects", project: "Projects",
  calendar: "Calendar",
  google: "Google Connect", gmail: "Google Connect", drive: "Google Connect",
  reminders: "Reminders", reminder: "Reminders",
  goals: "Goals & Habits", habits: "Goals & Habits", habit: "Goals & Habits",
  notes: "Notes",
  finance: "Finance", money: "Finance", paisa: "Finance",
  planning: "Financial Planning", "financial planning": "Financial Planning",
  vault: "Document Vault", documents: "Document Vault", "document vault": "Document Vault",
  water: "Water", paani: "Water", pani: "Water", hydration: "Water",
  focus: "Focus",
  people: "Calendar", birthdays: "Calendar", dost: "Calendar",
  music: "Music", gaana: "Music", gana: "Music", songs: "Music",
};

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

function parseAmount(text: string): { amount: number; rest: string } | null {
  const match = text.match(/₹?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|hazaar|hazar)?\b/i);
  if (!match) return null;
  let amount = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (match[2]) amount *= 1000;
  const rest = (text.slice(0, match.index) + " " + text.slice((match.index ?? 0) + match[0].length))
    .replace(/\s+/g, " ")
    .trim();
  return { amount, rest };
}

function validMonthDay(day: number, month: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(2024, month - 1, day)); // leap year so 29 Feb is valid
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseBirthdayDate(text: string): { monthDay: string; birthYear?: number; name: string } | null {
  const trimmed = text.trim();
  // DD/MM[/YYYY] or DD-MM[-YYYY]
  let m = trimmed.match(/^(.*?)\s+(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?$/);
  if (m) {
    const monthDay = validMonthDay(Number(m[2]), Number(m[3]));
    if (monthDay && m[1].trim()) return { monthDay, birthYear: m[4] ? Number(m[4]) : undefined, name: m[1].trim() };
    return null;
  }
  // DD MMM [YYYY]
  m = trimmed.match(/^(.*?)\s+(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/i);
  if (m && MONTHS[m[3].toLowerCase()]) {
    const monthDay = validMonthDay(Number(m[2]), MONTHS[m[3].toLowerCase()]);
    if (monthDay && m[1].trim()) return { monthDay, birthYear: m[4] ? Number(m[4]) : undefined, name: m[1].trim() };
    return null;
  }
  // MMM DD [YYYY]
  m = trimmed.match(/^(.*?)\s+([a-z]+)\s+(\d{1,2})(?:\s+(\d{4}))?$/i);
  if (m && MONTHS[m[2].toLowerCase()]) {
    const monthDay = validMonthDay(Number(m[3]), MONTHS[m[2].toLowerCase()]);
    if (monthDay && m[1].trim()) return { monthDay, birthYear: m[4] ? Number(m[4]) : undefined, name: m[1].trim() };
    return null;
  }
  return null;
}

const DUE_WORDS: Array<{ words: string[]; offset: number; label: string }> = [
  { words: ["parso", "parson", "day after tomorrow"], offset: 2, label: "day after tomorrow" },
  { words: ["kal", "tomorrow"], offset: 1, label: "tomorrow" },
  { words: ["aaj", "today"], offset: 0, label: "today" },
];

export function parseCommand(rawInput: string): ParsedCommand | null {
  const input = rawInput.trim().replace(/\s+/g, " ");
  if (!input) return null;
  const lower = input.toLowerCase();
  const head = lower.split(" ")[0];
  const tail = input.slice(head.length).trim();
  const tailLower = tail.toLowerCase();

  // Navigation: go/open/kholo <section>
  if (["go", "open", "kholo", "show"].includes(head) && tailLower) {
    const view = SECTION_ALIASES[tailLower];
    if (view) return { kind: "navigate", view, label: `Open ${view}` };
    return null;
  }

  // Expense / kharcha
  if (["expense", "kharcha", "kharch", "spent", "spend"].includes(head)) {
    const parsed = parseAmount(tail);
    if (!parsed) return null;
    const note = parsed.rest || "Expense";
    return { kind: "expense", amount: parsed.amount, note, label: `Add expense ${inr(parsed.amount)} · ${note}` };
  }

  // Task / todo
  if (["task", "todo", "addtask"].includes(head) && tail) {
    let title = tail;
    let dueOffsetDays: number | null = null;
    let dueLabel = "";
    for (const due of DUE_WORDS) {
      for (const word of due.words) {
        const pattern = new RegExp(`(^|\\s)${word.replace(/ /g, "\\s+")}(?=\\s|$)`, "i");
        if (pattern.test(title)) {
          title = title.replace(pattern, " ").replace(/\s+/g, " ").trim();
          dueOffsetDays = due.offset;
          dueLabel = due.label;
          break;
        }
      }
      if (dueOffsetDays !== null) break;
    }
    if (!title) return null;
    return {
      kind: "task",
      title,
      dueOffsetDays,
      label: `Add task “${title}”${dueLabel ? ` · due ${dueLabel}` : ""}`,
    };
  }

  // Note
  if (head === "note" && tail) {
    return { kind: "note", title: tail, label: `Add note “${tail}”` };
  }

  // Water / paani
  if (["paani", "pani", "water", "hydration"].includes(head)) {
    if (!tail) return { kind: "navigate", view: "Water", label: "Open Water" };
    const litre = tailLower.match(/(\d+(?:\.\d+)?)\s*(l|litre|litres|liter|liters)\b/);
    const plain = tailLower.match(/(\d+(?:\.\d+)?)/);
    const amountMl = litre ? Math.round(Number(litre[1]) * 1000) : plain ? Math.round(Number(plain[1])) : NaN;
    if (!Number.isFinite(amountMl) || amountMl <= 0 || amountMl > 5000) return null;
    return { kind: "water", amountMl, label: `Log ${amountMl} ml water` };
  }

  // Focus
  if (head === "focus") {
    const mins = tailLower.match(/(\d{1,3})/);
    const minutes = mins ? Number(mins[1]) : 25;
    if (minutes < 1 || minutes > 180) return null;
    return { kind: "focus", minutes, label: `Start ${minutes} min focus` };
  }

  // Theme
  if (head === "theme" || head === "themes") {
    if (!tail) return { kind: "theme-chooser", label: "Open theme settings" };
    if (["ivory", "editorial", "a"].includes(tailLower))
      return { kind: "theme-variant", variant: "ivory", label: "Open theme settings" };
    if (["sage", "brass", "f"].includes(tailLower))
      return { kind: "theme-variant", variant: "sage", label: "Open theme settings" };
    if (["dark", "night", "raat"].includes(tailLower))
      return { kind: "theme-mode", mode: "dark", label: "Switch to dark mode" };
    if (["light", "din", "day"].includes(tailLower))
      return { kind: "theme-mode", mode: "light", label: "Switch to light mode" };
    if (["badlo", "badal", "change", "toggle", "switch", "dusra", "doosra"].includes(tailLower))
      return { kind: "theme-toggle-variant", label: "Open theme settings" };
    if (["choose", "chooser", "pick"].includes(tailLower))
      return { kind: "theme-chooser", label: "Open theme settings" };
    return null;
  }

  // Music: music <query> (lofi/bollywood/focus/punjabi shortcuts search YouTube) | music band karo
  if (["music", "gaana", "gana", "song", "songs", "play"].includes(head)) {
    if (!tail) return { kind: "navigate", view: "Music", label: "Open Music" };
    if (["band karo", "band", "stop", "pause", "ruk jao", "roko", "chup"].includes(tailLower))
      return { kind: "music-stop", label: "Stop music" };
    if (["recommend", "recommendations", "suggestions", "suggest", "tumhare liye", "kuch sunao", "kuch naya"].includes(tailLower))
      return { kind: "navigate", view: "Music", label: "Open Music" };
    if (tailLower.startsWith("import ") && tail.slice(7).trim())
      return { kind: "music-import", input: tail.slice(7).trim(), label: "Import YouTube playlist" };
    if (tailLower.includes("youtube.com/playlist") || tailLower.includes("music.youtube.com/playlist") ||
        /[?&]list=/.test(tailLower))
      return { kind: "music-import", input: tail, label: "Import YouTube playlist" };
    const shortcuts: Record<string, string> = {
      lofi: "lofi hip hop radio", "lo-fi": "lofi hip hop radio", chill: "lofi chill beats",
      bollywood: "bollywood songs", hindi: "hindi songs", arijit: "arijit singh songs",
      focus: "focus music no lyrics", study: "study music", padhai: "study music",
      punjabi: "punjabi songs",
    };
    const shortcutQuery = shortcuts[tailLower];
    if (shortcutQuery)
      return { kind: "music-search", query: shortcutQuery, label: `Play ${tail} · YouTube search` };
    return { kind: "music-search", query: tail, label: `Play “${tail}” on Music` };
  }

  // Birthday add
  if (["birthday", "bday", "janamdin"].includes(head) && tail) {
    const parsed = parseBirthdayDate(tail);
    if (!parsed) return null;
    const [mm, dd] = parsed.monthDay.split("-").map(Number);
    const when = new Date(2024, mm - 1, dd).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    return {
      kind: "birthday",
      name: parsed.name,
      monthDay: parsed.monthDay,
      birthYear: parsed.birthYear,
      label: `Add birthday · ${parsed.name} · ${when}`,
    };
  }

  // Natural language task: "kal 5 baje dealer ko call", "tomorrow 5pm dealer call"
  {
    let title = input;
    let dueOffsetDays: number | null = null;
    let dueWord = "";
    for (const due of DUE_WORDS) for (const word of due.words) {
      const pattern = new RegExp(`(^|\\s)${word.replace(/ /g, "\\s+")}(?=\\s|$)`, "i");
      if (pattern.test(title)) { title = title.replace(pattern, " "); dueOffsetDays = due.offset; dueWord = due.label; break; }
    }
    let dueTime: string | undefined;
    const timeMatch = title.match(/(\d{1,2})(?::(\d{2}))?\s*(baje|am|pm)\b/i);
    if (timeMatch) {
      let hour = Number(timeMatch[1]); const minute = Number(timeMatch[2] ?? 0);
      const marker = timeMatch[3].toLowerCase();
      if (marker === "pm" && hour < 12) hour += 12;
      if (marker === "am" && hour === 12) hour = 0;
      if (marker === "baje" && hour >= 1 && hour <= 7) hour += 12; // 5 baje = 5 PM in context
      if (hour <= 23 && minute <= 59) dueTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
      title = title.replace(timeMatch[0], " ");
    }
    if (dueOffsetDays !== null || dueTime) {
      title = title.replace(/\b(ko|mein|par|remind|reminder)\b/gi, " ").replace(/\s+/g, " ").trim();
      if (title.length >= 2) {
        const clean = title.charAt(0).toUpperCase() + title.slice(1);
        const when = [dueWord ? dueWord.charAt(0).toUpperCase() + dueWord.slice(1) : "", dueTime ? new Date(`2000-01-01T${dueTime}`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : ""].filter(Boolean).join(" · ");
        return { kind: "task", title: clean, dueOffsetDays, dueTime, label: `${clean}${when ? ` · ${when}` : ""}` };
      }
    }
  }
  return null;
}
