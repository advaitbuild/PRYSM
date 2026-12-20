"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Cake, CheckCircle2, ChevronLeft, ChevronRight, Circle, FolderKanban,
  Pencil, Plus, Trash2, X,
} from "lucide-react";
import {
  birthdayLabel, birthdaysOnDate, daysUntilBirthday, isDuplicateGoogleBirthday,
  isValidMonthDay, sortedByNextBirthday, turningAge, type Person,
} from "@/lib/people";

export type CalendarTask = {
  id: string; title: string; area: string; dueKey: string; priority: string;
  done: boolean; projectName?: string;
};
export type CalendarProject = { id: string; name: string; category: string; dueKey: string };

type GoogleEvent = {
  id: string; summary?: string; location?: string; htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
};

type Props = {
  tasks: CalendarTask[];
  projects: CalendarProject[];
  people: Person[];
  setPeople: (updater: (previous: Person[]) => Person[]) => void;
  todayKey: string;
  notify: (message: string) => void;
  onAddTask: (dateKey: string) => void;
  onToggleTask: (taskId: string) => void;
  onEditTask: (taskId: string) => void;
  onOpenProject: (projectId: string) => void;
  /** External request to open the add-birthday form (command palette / home strip). */
  birthdayFormRequest: { nonce: number; dateKey?: string } | null;
};

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function keyOf(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
function addDays(key: string, days: number): string {
  const date = new Date(key + "T12:00:00");
  date.setDate(date.getDate() + days);
  return keyOf(date);
}
function eventDateKeys(event: GoogleEvent): string[] {
  const startRaw = event.start?.date ?? event.start?.dateTime;
  if (!startRaw) return [];
  const startKey = event.start?.date ?? keyOf(new Date(startRaw));
  let endKey = startKey;
  if (event.end?.date) endKey = addDays(event.end.date, -1); // all-day end is exclusive
  else if (event.end?.dateTime) endKey = keyOf(new Date(event.end.dateTime));
  if (endKey < startKey) endKey = startKey;
  const keys: string[] = [];
  for (let cursor = startKey, guard = 0; cursor <= endKey && guard < 31; cursor = addDays(cursor, 1), guard++) {
    keys.push(cursor);
  }
  return keys;
}
function eventTimeLabel(event: GoogleEvent): string {
  if (event.start?.date) return "All day";
  if (!event.start?.dateTime) return "Google Calendar";
  return new Date(event.start.dateTime).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function CalendarView({
  tasks, projects, people, setPeople, todayKey, notify,
  onAddTask, onToggleTask, onEditTask, onOpenProject, birthdayFormRequest,
}: Props) {
  const [month, setMonth] = useState(() => {
    const now = new Date(todayKey + "T12:00:00");
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [googleEvents, setGoogleEvents] = useState<GoogleEvent[]>([]);
  const [googleState, setGoogleState] = useState<"loading" | "ok" | "unavailable">("loading");

  // Monday-first 6-week grid, Apple Calendar style.
  const gridStart = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // Mon = 0
    first.setDate(first.getDate() - offset);
    return keyOf(first);
  }, [month]);
  const gridDays = useMemo(
    () => Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)),
    [gridStart],
  );

  // Google Calendar events for the visible grid (existing API route; silent if not connected).
  useEffect(() => {
    let alive = true;
    setGoogleState("loading");
    const from = new Date(gridStart + "T00:00:00").toISOString();
    const to = new Date(addDays(gridStart, 42) + "T00:00:00").toISOString();
    (async () => {
      try {
        const collected: GoogleEvent[] = [];
        let pageToken = "";
        for (let page = 0; page < 4; page++) {
          const params = new URLSearchParams({ service: "calendar", action: "list", from, to });
          if (pageToken) params.set("pageToken", pageToken);
          const response = await fetch("/api/google/data?" + params.toString());
          if (!response.ok) throw new Error("unavailable");
          const data = await response.json();
          collected.push(...((data.items ?? []) as GoogleEvent[]));
          pageToken = data.nextPageToken ?? "";
          if (!pageToken) break;
        }
        if (!alive) return;
        // Dedupe identical Google events (same title + start), then drop Google
        // birthdays that duplicate a local person on the same date.
        const seen = new Set<string>();
        const deduped = collected.filter((event) => {
          const signature = (event.summary ?? "") + "|" + (event.start?.date ?? event.start?.dateTime ?? "");
          if (seen.has(signature)) return false;
          seen.add(signature);
          return true;
        });
        setGoogleEvents(deduped);
        setGoogleState("ok");
      } catch {
        if (alive) { setGoogleEvents([]); setGoogleState("unavailable"); }
      }
    })();
    return () => { alive = false; };
  }, [gridStart]);

  const visibleGoogleEvents = useMemo(
    () => googleEvents.filter((event) =>
      !eventDateKeys(event).some((dateKey) =>
        isDuplicateGoogleBirthday(event.summary ?? "", dateKey, people))),
    [googleEvents, people],
  );

  const itemsOn = (dateKey: string) => ({
    birthdays: birthdaysOnDate(people, dateKey),
    google: visibleGoogleEvents.filter((event) => eventDateKeys(event).includes(dateKey)),
    tasks: tasks.filter((task) => task.dueKey === dateKey),
    projects: projects.filter((project) => project.dueKey === dateKey),
  });

  // ---- People / birthday form (inside Calendar) ----
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [day, setDay] = useState("");
  const [formMonth, setFormMonth] = useState("");
  const [year, setYear] = useState("");
  const [relation, setRelation] = useState("");
  const [note, setNote] = useState("");
  const [lastContacted, setLastContacted] = useState("");
  const [search, setSearch] = useState("");
  const formRef = useRef<HTMLFormElement | null>(null);
  const handledRequest = useRef(0);

  const resetForm = () => {
    setEditingId(null);
    setName(""); setDay(""); setFormMonth(""); setYear("");
    setRelation(""); setNote(""); setLastContacted("");
    setFormOpen(false);
  };
  const openAddForm = (prefillDateKey?: string) => {
    resetForm();
    if (prefillDateKey) {
      setFormMonth(String(Number(prefillDateKey.slice(5, 7))));
      setDay(String(Number(prefillDateKey.slice(8, 10))));
    }
    setFormOpen(true);
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };
  const openEditor = (person: Person) => {
    setEditingId(person.id);
    setName(person.name);
    setFormMonth(String(Number(person.monthDay.slice(0, 2))));
    setDay(String(Number(person.monthDay.slice(3, 5))));
    setYear(person.birthYear ? String(person.birthYear) : "");
    setRelation(person.relation ?? "");
    setNote(person.note ?? "");
    setLastContacted(person.lastContacted ?? "");
    setFormOpen(true);
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  useEffect(() => {
    if (!birthdayFormRequest || birthdayFormRequest.nonce === handledRequest.current) return;
    handledRequest.current = birthdayFormRequest.nonce;
    openAddForm(birthdayFormRequest.dateKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [birthdayFormRequest]);

  const submitPerson = (event: React.FormEvent) => {
    event.preventDefault();
    const monthDay = `${String(Number(formMonth)).padStart(2, "0")}-${String(Number(day)).padStart(2, "0")}`;
    if (!name.trim() || !isValidMonthDay(monthDay)) {
      notify("Naam aur sahi birthday date daalo (din + mahina).");
      return;
    }
    const birthYear = year.trim() ? Number(year) : undefined;
    if (birthYear !== undefined && (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > Number(todayKey.slice(0, 4)))) {
      notify("Birth year sahi nahi lag raha — khaali bhi chhod sakte ho.");
      return;
    }
    const record: Person = {
      id: editingId ?? crypto.randomUUID(),
      name: name.trim(),
      monthDay,
      birthYear,
      relation: relation.trim() || undefined,
      note: note.trim() || undefined,
      lastContacted: lastContacted || undefined,
    };
    if (editingId) {
      setPeople((previous) => previous.map((p) => (p.id === editingId ? record : p)));
      notify(`${record.name} update ho gaya.`);
    } else {
      setPeople((previous) => [record, ...previous]);
      notify(`${record.name} ka birthday Calendar mein add ho gaya · ${birthdayLabel(record, todayKey)}`);
    }
    resetForm();
  };

  const sortedPeople = useMemo(() => sortedByNextBirthday(people, todayKey), [people, todayKey]);
  const visiblePeople = sortedPeople.filter((p) =>
    (p.name + " " + (p.relation ?? "") + " " + (p.note ?? "")).toLowerCase().includes(search.trim().toLowerCase()));
  const selected = itemsOn(selectedDate);
  const selectedEmpty = !selected.birthdays.length && !selected.google.length && !selected.tasks.length && !selected.projects.length;
  const monthBirthdays = people.filter((person) =>
    gridDays.some((dateKey) => dateKey.slice(0, 7) === keyOf(month).slice(0, 7) &&
      birthdaysOnDate([person], dateKey).length > 0)).length;

  const goToday = () => {
    const now = new Date(todayKey + "T12:00:00");
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(todayKey);
  };
  const shiftMonth = (delta: number) =>
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SEE THE BIGGER PICTURE</div>
          <h1>Calendar</h1>
          <p>Tasks, deadlines, Google events aur birthdays — sab ek hi calendar mein.</p>
        </div>
        <button className="primary-button" onClick={() => openAddForm(selectedDate)}>
          <Plus size={15} /> Add birthday
        </button>
      </div>

      <div className="surface calendar-surface">
        <div className="calendar-head">
          <div>
            <h3>{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h3>
            <small>
              {tasks.filter((t) => t.dueKey).length} dated tasks · {projects.filter((p) => p.dueKey).length} project deadlines
              {" · "}{monthBirthdays} birthday{monthBirthdays === 1 ? "" : "s"} is mahine
              {googleState === "ok" ? ` · ${visibleGoogleEvents.length} Google events` : googleState === "loading" ? " · Google events load ho rahe hain…" : ""}
            </small>
          </div>
          <div>
            <button className="text-action" onClick={goToday}>Today</button>
            <button className="icon-quiet" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft /></button>
            <button className="icon-quiet" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight /></button>
          </div>
        </div>

        <div className="calendar-grid calendar-grid-apple" role="grid" aria-label={month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}>
          {WEEKDAYS.map((d) => <b className="weekday" key={d}>{d}</b>)}
          {gridDays.map((dateKey) => {
            const date = new Date(dateKey + "T12:00:00");
            const inMonth = date.getMonth() === month.getMonth();
            const items = itemsOn(dateKey);
            const chips: Array<{ key: string; label: string; kind: string }> = [
              ...items.birthdays.map((person) => ({
                key: "b-" + person.id,
                label: `🎂 ${person.name}${turningAge(person, dateKey) ? ` · ${turningAge(person, dateKey)}` : ""}`,
                kind: "birthday",
              })),
              ...items.google.map((event) => ({ key: "g-" + event.id, label: event.summary || "Untitled event", kind: "google" })),
              ...items.tasks.map((task) => ({ key: "t-" + task.id, label: task.title, kind: task.done ? "task done" : "task" })),
              ...items.projects.map((project) => ({ key: "p-" + project.id, label: project.name, kind: "project" })),
            ];
            return (
              <button
                type="button"
                key={dateKey}
                role="gridcell"
                aria-label={`${date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}${chips.length ? `, ${chips.length} item${chips.length === 1 ? "" : "s"}` : ""}`}
                aria-selected={dateKey === selectedDate}
                className={`calendar-day ${inMonth ? "" : "outside-month"} ${dateKey === todayKey ? "is-today" : ""} ${dateKey === selectedDate ? "is-selected" : ""}`}
                onClick={() => {
                  setSelectedDate(dateKey);
                  if (!inMonth) setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
                }}
                onDoubleClick={() => openAddForm(dateKey)}
              >
                <span>{date.getDate()}</span>
                <span className="calendar-chips">
                  {chips.slice(0, 3).map((chip) => (
                    <em key={chip.key} className={`calendar-chip chip-${chip.kind}`} title={chip.label}>{chip.label}</em>
                  ))}
                  {chips.length > 3 && <em className="calendar-chip chip-more">+{chips.length - 3} more</em>}
                </span>
              </button>
            );
          })}
        </div>
        <p className="calendar-hint">Kisi date pe double-click karo toh us din ka birthday add hoga. 🎂 wale chips tumhare People ke birthdays hain — har saal khud repeat hote hain.</p>
      </div>

      <section className="surface calendar-agenda">
        <div className="surface-head">
          <div>
            <div className="eyebrow">DAY AGENDA</div>
            <h3>{new Date(selectedDate + "T12:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h3>
          </div>
          <div className="calendar-agenda-actions">
            <button className="text-action" onClick={() => openAddForm(selectedDate)}><Cake size={14} /> Add birthday</button>
            <button className="text-action" onClick={() => onAddTask(selectedDate)}><Plus size={14} /> Add task</button>
          </div>
        </div>

        {selected.birthdays.map((person) => (
          <div className="calendar-agenda-row birthday-agenda-row" key={"b-" + person.id}>
            <div className="agenda-birthday-mark"><Cake size={15} /></div>
            <div className="agenda-event">
              <b>🎂 {person.name} ka birthday{turningAge(person, selectedDate) ? ` · ${turningAge(person, selectedDate)} saal ke ho rahe hain` : ""}</b>
              <small>All day · har saal{person.relation ? ` · ${person.relation}` : ""}{person.note ? ` · ${person.note}` : ""}</small>
            </div>
            <button
              className="text-action"
              title="Aaj baat ho gayi"
              onClick={() => {
                setPeople((previous) => previous.map((p) => (p.id === person.id ? { ...p, lastContacted: todayKey } : p)));
                notify(`${person.name} se baat note kar li.`);
              }}
            >
              Baat ho gayi
            </button>
            <button className="icon-quiet" onClick={() => openEditor(person)} aria-label={`Edit ${person.name}`}><Pencil size={14} /></button>
          </div>
        ))}

        {selected.google.map((event) => (
          <div className="calendar-agenda-row" key={"g-" + event.id}>
            <div className="agenda-google-mark">G</div>
            <div className="agenda-event">
              <b>{event.summary || "Untitled event"}</b>
              <small>{eventTimeLabel(event)}{event.location ? ` · ${event.location}` : ""} · Google Calendar</small>
            </div>
            {event.htmlLink && (
              <a className="text-action" href={event.htmlLink} target="_blank" rel="noreferrer">Open</a>
            )}
          </div>
        ))}

        {selected.tasks.map((task) => (
          <div className="calendar-agenda-row" key={"t-" + task.id}>
            <button className="agenda-check" onClick={() => onToggleTask(task.id)} aria-label={(task.done ? "Reopen " : "Complete ") + task.title}>
              {task.done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
            </button>
            <div className="agenda-event">
              <b className={task.done ? "milestone-done" : ""}>{task.title}</b>
              <small>{task.area} · {task.priority} priority{task.projectName ? " · " + task.projectName : ""}</small>
            </div>
            <button className="icon-quiet" onClick={() => onEditTask(task.id)} aria-label="Edit task"><Pencil size={14} /></button>
          </div>
        ))}

        {selected.projects.map((project) => (
          <div className="calendar-agenda-row" key={"p-" + project.id}>
            <div className="agenda-project-mark"><FolderKanban size={15} /></div>
            <div className="agenda-event">
              <b>{project.name}</b>
              <small>Project deadline · {project.category}</small>
            </div>
            <button className="text-action" onClick={() => onOpenProject(project.id)}>Open project</button>
          </div>
        ))}

        {selectedEmpty && <div className="empty-state">Is din kuch nahi hai. Birthday add karna hai toh upar wala button dabao.</div>}
      </section>

      {formOpen && (
        <form ref={formRef} className="surface people-form" onSubmit={submitPerson} aria-label={editingId ? "Edit person" : "Add birthday"}>
          <div className="surface-head">
            <div><div className="eyebrow">{editingId ? "EDIT PERSON" : "NEW BIRTHDAY"}</div><h3>{editingId ? "Details badlo" : "Kiska birthday Calendar mein daalna hai?"}</h3></div>
            <button type="button" className="icon-quiet" onClick={resetForm} aria-label="Close form"><X size={16} /></button>
          </div>
          <div className="people-form-grid">
            <label>Naam<input autoFocus required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mom, Vaibhav bhai" maxLength={120} /></label>
            <label>Relation (optional)<input value={relation} onChange={(e) => setRelation(e.target.value)} placeholder="Family, Dost, Bhai…" maxLength={80} /></label>
            <label>Din<input required type="number" min="1" max="31" value={day} onChange={(e) => setDay(e.target.value)} placeholder="14" /></label>
            <label>Mahina
              <select required value={formMonth} onChange={(e) => setFormMonth(e.target.value)}>
                <option value="">Chuno</option>
                {MONTH_NAMES.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
              </select>
            </label>
            <label>Saal (optional)<input type="number" min="1900" max={todayKey.slice(0, 4)} value={year} onChange={(e) => setYear(e.target.value)} placeholder="Pata ho toh" /></label>
            <label>Last baat kab hui (optional)<input type="date" value={lastContacted} onChange={(e) => setLastContacted(e.target.value)} /></label>
            <label className="people-form-wide">Note (optional)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Gift idea, pasand, kuch bhi" maxLength={500} /></label>
          </div>
          <div className="dialog-actions">
            <button type="button" className="outline-button" onClick={resetForm}>Cancel</button>
            <button type="submit" className="primary-button">{editingId ? "Save changes" : "Calendar mein add karo"}</button>
          </div>
        </form>
      )}

      <section className="surface reminder-list calendar-birthdays">
        <div className="surface-head">
          <div>
            <div className="eyebrow">BIRTHDAYS · CALENDAR KE ANDAR</div>
            <h3>Aane wale birthdays, sabse paas wala pehle</h3>
          </div>
          {people.length > 3 && (
            <input className="people-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Naam dhundo…" aria-label="Search people" />
          )}
        </div>
        {visiblePeople.map((person) => {
          const days = daysUntilBirthday(person.monthDay, todayKey);
          return (
            <div className={`reminder-row people-row ${days === 0 ? "is-today" : days <= 7 ? "is-soon" : ""}`} key={person.id}>
              <div className="reminder-mark"><Cake size={16} /></div>
              <div className="reminder-copy">
                <b>{person.name}{person.relation ? <small className="people-relation"> · {person.relation}</small> : null}</b>
                <small>
                  {birthdayLabel(person, todayKey)}
                  {person.note ? ` · ${person.note}` : ""}
                  {person.lastContacted ? ` · last baat ${person.lastContacted}` : ""}
                </small>
              </div>
              <span className={days === 0 ? "reminder-date overdue" : "reminder-date"}>
                {days === 0 ? "Aaj 🎂" : days === 1 ? "Kal" : `${days} din`}
              </span>
              <button
                className="icon-quiet"
                title="Aaj baat ho gayi"
                aria-label={`Mark ${person.name} contacted today`}
                onClick={() => {
                  setPeople((previous) => previous.map((p) => (p.id === person.id ? { ...p, lastContacted: todayKey } : p)));
                  notify(`${person.name} se baat note kar li.`);
                }}
              >
                <CheckCircle2 size={14} />
              </button>
              <button className="icon-quiet" aria-label={`Edit ${person.name}`} onClick={() => openEditor(person)}><Pencil size={14} /></button>
              <button
                className="icon-quiet"
                aria-label={`Delete ${person.name}`}
                onClick={() => {
                  if (window.confirm(`${person.name} ka birthday Calendar se hata dein?`)) {
                    setPeople((previous) => previous.filter((p) => p.id !== person.id));
                    notify(`${person.name} hata diya.`);
                  }
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
        {people.length === 0 && (
          <div className="empty-state">
            Abhi koi birthday nahi hai. Upar “Add birthday” se pehla add karo, kisi date pe double-click karo, ya ⌘K dabaa ke “birthday Mom 14 Mar” type karo — woh seedha is calendar pe dikhega.
          </div>
        )}
        {people.length > 0 && visiblePeople.length === 0 && <div className="empty-state">Is naam ka koi nahi mila.</div>}
      </section>
    </>
  );
}
