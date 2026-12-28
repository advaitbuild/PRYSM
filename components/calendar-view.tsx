"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Cake, CalendarPlus, CheckCircle2, ChevronLeft, ChevronRight, Circle,
  FolderKanban, Pencil, Plus, Trash2, X,
} from "lucide-react";
import { readCache, writeCache } from "@/lib/swr-cache";
import { DatePicker, TimePicker } from "@/components/date-time-picker";
import { EmptyState } from "@/components/premium-interactions";
import {
  birthdaysOnDate, isDuplicateGoogleBirthday, turningAge, type Person,
} from "@/lib/people";

export type CalendarTask = {
  id: string; title: string; area: string; dueKey: string; priority: string;
  done: boolean; projectName?: string;
};
export type CalendarProject = { id: string; name: string; category: string; dueKey: string };

type GoogleEvent = {
  id: string; summary?: string; location?: string; description?: string; htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
};

type Props = {
  tasks: CalendarTask[];
  projects: CalendarProject[];
  /** Previously saved birthdays only reflect here as chips/agenda rows — no management UI. */
  people: Person[];
  todayKey: string;
  notify: (message: string, undo?: () => void) => void;
  onAddTask: (dateKey: string) => void;
  onToggleTask: (taskId: string) => void;
  onEditTask: (taskId: string) => void;
  onOpenProject: (projectId: string) => void;
};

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
  const start = new Date(event.start.dateTime).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (!event.end?.dateTime) return start;
  const end = new Date(event.end.dateTime).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return `${start} – ${end}`;
}
function timeInputValue(dateTime?: string): string {
  if (!dateTime) return "";
  const date = new Date(dateTime);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function CalendarView({
  tasks, projects, people, todayKey, notify,
  onAddTask, onToggleTask, onEditTask, onOpenProject,
}: Props) {
  const [month, setMonth] = useState(() => {
    const now = new Date(todayKey + "T12:00:00");
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [googleEvents, setGoogleEvents] = useState<GoogleEvent[]>([]);
  const [googleState, setGoogleState] = useState<"loading" | "ok" | "unavailable">("loading");
  const [createdIds, setCreatedIds] = useState<Set<string>>(new Set());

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

  // Google Calendar events for the visible grid (birthdays already in Google
  // Calendar simply show up here like any other event).
  useEffect(() => {
    let alive = true;
    const cacheKey = "calendar-events:" + gridStart;
    const hit = readCache<GoogleEvent[]>(cacheKey, 3 * 60 * 1000);
    if (hit) { setGoogleEvents(hit.value); setGoogleState("ok"); if (hit.fresh) return; }
    else setGoogleState("loading");
    const from = new Date(gridStart + "T00:00:00").toISOString();
    const to = new Date(addDays(gridStart, 42) + "T00:00:00").toISOString();
    (async () => {
      try {
        const collected: GoogleEvent[] = [];
        let pageToken = "";
        for (let page = 0; page < 4; page++) {
          const params = new URLSearchParams({ service: "calendar", action: "list", from, to, maxResults: "250" });
          if (pageToken) params.set("pageToken", pageToken);
          const response = await fetch("/api/google/data?" + params.toString(), { signal: AbortSignal.timeout(15000) });
          if (!response.ok) throw new Error("unavailable");
          const data = await response.json();
          collected.push(...((data.items ?? []) as GoogleEvent[]));
          pageToken = data.nextPageToken ?? "";
          if (!pageToken) break;
        }
        if (!alive) return;
        const seen = new Set<string>();
        const deduped = collected.filter((event) => {
          const signature = (event.summary ?? "") + "|" + (event.start?.date ?? event.start?.dateTime ?? "");
          if (seen.has(signature)) return false;
          seen.add(signature);
          return true;
        });
        setGoogleEvents(deduped);
        writeCache(cacheKey, deduped);
        setGoogleState("ok");
      } catch {
        if (alive && !hit) { setGoogleEvents([]); setGoogleState("unavailable"); }
      }
    })();
    return () => { alive = false; };
  }, [gridStart]);

  // Drop Google birthdays that duplicate a previously saved local birthday.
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

  // ---- Add / edit event (created in Google Calendar) ----
  const [eventFormOpen, setEventFormOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState(todayKey);
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:00");
  const [eventLocation, setEventLocation] = useState("");
  const [eventNotes, setEventNotes] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);
  const eventFormRef = useRef<HTMLFormElement | null>(null);
  const monthTouchX = useRef<number | null>(null);

  const openEventForm = (dateKey: string) => {
    setEditingEventId(null);
    setEventTitle("");
    setEventDate(dateKey);
    setAllDay(false);
    setStartTime("10:00");
    setEndTime("11:00");
    setEventLocation("");
    setEventNotes("");
    setEventFormOpen(true);
    window.setTimeout(() => eventFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };
  const openEventEditor = (event: GoogleEvent) => {
    setEditingEventId(event.id);
    setEventTitle(event.summary ?? "");
    setEventDate(eventDateKeys(event)[0] ?? selectedDate);
    setAllDay(Boolean(event.start?.date));
    setStartTime(timeInputValue(event.start?.dateTime) || "10:00");
    setEndTime(timeInputValue(event.end?.dateTime) || "11:00");
    setEventLocation(event.location ?? "");
    setEventNotes(event.description ?? "");
    setEventFormOpen(true);
    window.setTimeout(() => eventFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  const submitEvent = async (formEvent: React.FormEvent) => {
    formEvent.preventDefault();
    if (!eventTitle.trim()) { notify("Give the event a title."); return; }
    if (!allDay && endTime <= startTime) { notify("The end time must be after the start time."); return; }
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const payload = {
      summary: eventTitle.trim(),
      ...(eventLocation.trim() ? { location: eventLocation.trim() } : {}),
      ...(eventNotes.trim() ? { description: eventNotes.trim() } : {}),
      start: allDay
        ? { date: eventDate }
        : { dateTime: new Date(`${eventDate}T${startTime}:00`).toISOString(), timeZone },
      end: allDay
        ? { date: addDays(eventDate, 1) }
        : { dateTime: new Date(`${eventDate}T${endTime}:00`).toISOString(), timeZone },
    };
    setSavingEvent(true);
    try {
      const response = await fetch("/api/google/data", {
        method: "POST", signal: AbortSignal.timeout(20000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: "calendar",
          action: editingEventId ? "update" : "create",
          ...(editingEventId ? { id: editingEventId } : {}),
          event: payload,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save the event in Google Calendar.");
      const saved = data as GoogleEvent;
      setGoogleEvents((previous) =>
        editingEventId
          ? previous.map((event) => (event.id === editingEventId ? { ...event, ...saved } : event))
          : [...previous, saved]);
      if (saved.id) setCreatedIds((previous) => new Set(previous).add(saved.id));
      setGoogleState("ok");
      setSelectedDate(eventDate);
      const chosen = new Date(eventDate + "T12:00:00");
      setMonth(new Date(chosen.getFullYear(), chosen.getMonth(), 1));
      setEventFormOpen(false);
      setEditingEventId(null);
      notify(editingEventId ? "Event updated in Google Calendar." : "Event added to Google Calendar.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save the event in Google Calendar.");
    } finally {
      setSavingEvent(false);
    }
  };

  const deleteEvent = async (event: GoogleEvent) => {
    try {
      const response = await fetch("/api/google/data", {
        method: "POST", signal: AbortSignal.timeout(20000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: "calendar", action: "delete", id: event.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not delete the event.");
      setGoogleEvents((previous) => previous.filter((item) => item.id !== event.id));
      notify("Event deleted from Google Calendar.", () => {
        void (async () => {
          try {
            const restore = await fetch("/api/google/data", {
              method: "POST", signal: AbortSignal.timeout(20000),
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                service: "calendar",
                action: "create",
                event: {
                  summary: event.summary || "Untitled event",
                  ...(event.location ? { location: event.location } : {}),
                  ...(event.description ? { description: event.description } : {}),
                  start: event.start,
                  end: event.end,
                },
              }),
            });
            const saved = await restore.json().catch(() => ({}));
            if (!restore.ok) throw new Error(saved.error || "Could not restore the event.");
            setGoogleEvents((previous) => [...previous, saved as GoogleEvent]);
            if ((saved as GoogleEvent).id) setCreatedIds((previous) => new Set(previous).add((saved as GoogleEvent).id));
            notify("Event restored.");
          } catch (error) {
            notify(error instanceof Error ? error.message : "Could not restore the event.");
          }
        })();
      });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete the event.");
    }
  };

  const selected = itemsOn(selectedDate);
  const selectedEmpty = !selected.birthdays.length && !selected.google.length && !selected.tasks.length && !selected.projects.length;

  const goToday = () => {
    const now = new Date(todayKey + "T12:00:00");
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(todayKey);
  };
  const shiftMonth = (delta: number) =>
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));

  // Day timeline (phone): week strip + all-day row + hour blocks.
  const selectedWeekStart = (() => {
    const date = new Date(selectedDate + "T12:00:00");
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    return keyOf(date);
  })();
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(selectedWeekStart, i));
  const allDayGoogle = selected.google.filter((event) => event.start?.date);
  const timedGoogle = selected.google
    .filter((event) => event.start?.dateTime)
    .sort((a, b) => String(a.start?.dateTime).localeCompare(String(b.start?.dateTime)));
  const timelineHours = (() => {
    const starts = timedGoogle.map((event) => new Date(event.start!.dateTime!).getHours());
    const ends = timedGoogle.map((event) => event.end?.dateTime ? new Date(event.end.dateTime).getHours() : new Date(event.start!.dateTime!).getHours() + 1);
    const from = Math.min(8, ...(starts.length ? starts : [8]));
    const to = Math.max(20, ...(ends.length ? ends : [20]));
    return Array.from({ length: Math.min(24, to) - from + 1 }, (_, i) => from + i);
  })();

  return (
    <>
      <div className="page-heading calendar-page-heading">
        <div>
          <div className="eyebrow">SEE THE BIGGER PICTURE</div>
          <h1>Calendar</h1>
          <p>Tasks, deadlines and Google Calendar events — all in one calendar.</p>
        </div>
        <button className="primary-button" onClick={() => openEventForm(selectedDate)}>
          <CalendarPlus size={16} /> Add event
        </button>
      </div>

      <div className="surface calendar-surface">
        <div className="calendar-head">
          <div>
            <h3><span className="calendar-month-name">{month.toLocaleDateString("en-IN", { month: "long" })}</span><span className="calendar-month-year"> {month.getFullYear()}</span></h3>
            <small className="calendar-stats">
              {tasks.filter((t) => t.dueKey).length} dated tasks · {projects.filter((p) => p.dueKey).length} project deadlines
              {googleState === "ok" ? ` · ${visibleGoogleEvents.length} Google events` : googleState === "loading" ? " · loading Google events…" : ""}
            </small>
          </div>
          <div className="calendar-month-nav">
            <button className="text-action calendar-today-inline" onClick={goToday}>Today</button>
            <button className="icon-quiet" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft /></button>
            <button className="icon-quiet" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight /></button>
          </div>
        </div>

        <div className="calendar-grid calendar-grid-apple" role="grid" aria-label={month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
          onTouchStart={(event) => { monthTouchX.current = event.touches[0].clientX; }}
          onTouchEnd={(event) => {
            if (monthTouchX.current === null) return;
            const dx = event.changedTouches[0].clientX - monthTouchX.current;
            monthTouchX.current = null;
            if (Math.abs(dx) > 56) shiftMonth(dx < 0 ? 1 : -1);
          }}>
          {WEEKDAYS.map((d) => <b className="weekday" key={d} data-short={d[0]} aria-label={d}>{d}</b>)}
          {gridDays.map((dateKey) => {
            const date = new Date(dateKey + "T12:00:00");
            const inMonth = date.getMonth() === month.getMonth();
            const items = itemsOn(dateKey);
            const chips: Array<{ key: string; label: string; kind: string }> = [
              ...items.google.map((event) => ({ key: "g-" + event.id, label: event.summary || "Untitled event", kind: "google" })),
              ...items.birthdays.map((person) => ({
                key: "b-" + person.id,
                label: `🎂 ${person.name}${turningAge(person, dateKey) ? ` · ${turningAge(person, dateKey)}` : ""}`,
                kind: "birthday",
              })),
              ...items.tasks.map((task) => ({ key: "t-" + task.id, label: task.title, kind: task.done ? "task done" : "task" })),
              ...items.projects.map((project) => ({ key: "p-" + project.id, label: project.name, kind: "project" })),
            ];
            return (
              <button
                type="button"
                key={dateKey}
                role="gridcell"
                aria-label={`${date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}${dateKey === todayKey ? ", today" : ""}${chips.length ? `, ${chips.length} item${chips.length === 1 ? "" : "s"}` : ""}`}
                aria-selected={dateKey === selectedDate}
                className={`calendar-day ${inMonth ? "" : "outside-month"} ${dateKey === todayKey ? "is-today" : ""} ${dateKey === selectedDate ? "is-selected" : ""}`}
                onClick={() => {
                  setSelectedDate(dateKey);
                  if (!inMonth) setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
                }}
                onDoubleClick={() => openEventForm(dateKey)}
              >
                <span className="calendar-date-num">{date.getDate()}</span>
                <span className="calendar-chips">
                  {chips.slice(0, 3).map((chip) => (
                    <em key={chip.key} className={`calendar-chip chip-${chip.kind}`} title={chip.label}>{chip.label}</em>
                  ))}
                  {chips.length > 3 && <em className="calendar-chip chip-more">+{chips.length - 3} more</em>}
                </span>
                {chips.length > 0 && (
                  <span className="calendar-dots" aria-hidden="true">
                    {chips.slice(0, 3).map((chip) => <i key={chip.key} className={`dot-${chip.kind.split(" ")[0]}`} />)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="calendar-hint">Select a date to see its agenda. Double-click a date to add an event there.</p>
      </div>

      <div className="calendar-floating-actions">
        <button type="button" className="calendar-floating-today" onClick={goToday}>Today</button>
        <button type="button" className="calendar-floating-add" aria-label="Add event" onClick={() => openEventForm(selectedDate)}><Plus size={20} /></button>
      </div>

      <section className="surface calendar-agenda">
        <div className="surface-head">
          <div>
            <div className="eyebrow">DAY AGENDA</div>
            <h3>{new Date(selectedDate + "T12:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h3>
          </div>
          <div className="calendar-agenda-actions">
            <button className="text-action" onClick={() => openEventForm(selectedDate)}><CalendarPlus size={14} /> Add event</button>
            <button className="text-action" onClick={() => onAddTask(selectedDate)}><Plus size={14} /> Add task</button>
          </div>
        </div>

        <div className="calendar-day-timeline">
          <div className="calendar-week-strip" role="tablist" aria-label="Week">
            {weekDays.map((dateKey) => {
              const date = new Date(dateKey + "T12:00:00");
              const dayItems = itemsOn(dateKey);
              const count = dayItems.google.length + dayItems.birthdays.length + dayItems.tasks.length + dayItems.projects.length;
              return (
                <button type="button" key={dateKey} role="tab" aria-selected={dateKey === selectedDate}
                  className={`${dateKey === selectedDate ? "is-selected" : ""} ${dateKey === todayKey ? "is-today" : ""}`}
                  onClick={() => { setSelectedDate(dateKey); setMonth(new Date(date.getFullYear(), date.getMonth(), 1)); }}>
                  <small>{WEEKDAYS[(date.getDay() + 6) % 7][0]}</small>
                  <b>{date.getDate()}</b>
                  {count > 0 && <i aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {(allDayGoogle.length > 0 || selected.birthdays.length > 0 || selected.tasks.length > 0 || selected.projects.length > 0) && (
            <div className="calendar-allday-row">
              <span className="calendar-allday-label">all-day</span>
              <div className="calendar-allday-chips">
                {allDayGoogle.map((event) => (
                  <span className="calendar-allday-chip chip-google" key={"ag-" + event.id}>{event.summary || "Untitled event"}</span>
                ))}
                {selected.birthdays.map((person) => (
                  <span className="calendar-allday-chip chip-birthday" key={"ab-" + person.id}>🎂 {person.name}&rsquo;s birthday{turningAge(person, selectedDate) ? ` · ${turningAge(person, selectedDate)}` : ""}</span>
                ))}
                {selected.tasks.map((task) => (
                  <button type="button" className={`calendar-allday-chip chip-task ${task.done ? "done" : ""}`} key={"at-" + task.id}
                    onClick={() => onToggleTask(task.id)} aria-label={(task.done ? "Reopen " : "Complete ") + task.title}>
                    {task.done ? <CheckCircle2 size={14} /> : <Circle size={14} />} {task.title}
                  </button>
                ))}
                {selected.projects.map((project) => (
                  <button type="button" className="calendar-allday-chip chip-project" key={"ap-" + project.id} onClick={() => onOpenProject(project.id)}>
                    {project.name} deadline
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="calendar-hours">
            {timelineHours.map((hour) => {
              const hourEvents = timedGoogle.filter((event) => new Date(event.start!.dateTime!).getHours() === hour);
              return (
                <div className="calendar-hour-row" key={hour}>
                  <span className="calendar-hour-label">{String(hour).padStart(2, "0")}:00</span>
                  <div className="calendar-hour-events">
                    {hourEvents.map((event) => {
                      const start = new Date(event.start!.dateTime!);
                      const end = event.end?.dateTime ? new Date(event.end.dateTime) : new Date(start.getTime() + 60 * 60000);
                      const minutes = Math.max(30, Math.round((end.getTime() - start.getTime()) / 60000));
                      return (
                        <div className="calendar-hour-block" key={"hb-" + event.id}
                          style={{ minHeight: Math.min(220, Math.max(52, minutes * 0.8)) }}>
                          <b>{event.summary || "Untitled event"}</b>
                          <small>{eventTimeLabel(event)}{event.location ? ` · ${event.location}` : ""}</small>
                          <span className="calendar-hour-block-actions">
                            {createdIds.has(event.id) && (
                              <>
                                <button type="button" onClick={() => openEventEditor(event)} aria-label="Edit event"><Pencil size={14} /></button>
                                <button type="button" onClick={() => deleteEvent(event)} aria-label="Delete event"><Trash2 size={14} /></button>
                              </>
                            )}
                            {event.htmlLink && <a href={event.htmlLink} target="_blank" rel="noreferrer">Open</a>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {selectedEmpty && <p className="calendar-timeline-empty">Nothing on this day. Tap + to add an event.</p>}
        </div>

        {selected.google.map((event) => (
          <div className="calendar-agenda-row" key={"g-" + event.id}>
            <div className="agenda-google-mark">G</div>
            <div className="agenda-event">
              <b>{event.summary || "Untitled event"}</b>
              <small>{eventTimeLabel(event)}{event.location ? ` · ${event.location}` : ""} · Google Calendar</small>
            </div>
            {createdIds.has(event.id) && (
              <>
                <button className="icon-quiet" onClick={() => openEventEditor(event)} aria-label="Edit event"><Pencil size={14} /></button>
                <button className="icon-quiet" onClick={() => deleteEvent(event)} aria-label="Delete event"><Trash2 size={14} /></button>
              </>
            )}
            {event.htmlLink && (
              <a className="text-action" href={event.htmlLink} target="_blank" rel="noreferrer">Open</a>
            )}
          </div>
        ))}

        {selected.birthdays.map((person) => (
          <div className="calendar-agenda-row" key={"b-" + person.id}>
            <div className="agenda-birthday-mark"><Cake size={16} /></div>
            <div className="agenda-event">
              <b>🎂 {person.name}&rsquo;s birthday{turningAge(person, selectedDate) ? ` · turns ${turningAge(person, selectedDate)}` : ""}</b>
              <small>All day{person.relation ? ` · ${person.relation}` : ""}</small>
            </div>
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
            <div className="agenda-project-mark"><FolderKanban size={16} /></div>
            <div className="agenda-event">
              <b>{project.name}</b>
              <small>Project deadline · {project.category}</small>
            </div>
            <button className="text-action" onClick={() => onOpenProject(project.id)}>Open project</button>
          </div>
        ))}

        {selectedEmpty && <EmptyState title="Nothing on this day" text="A clear day. Add an event or a task when you are ready." actionLabel="Add event" onAction={() => openEventForm(selectedDate)}/>} 
      </section>

      {eventFormOpen && (
        <form ref={eventFormRef} className="surface people-form calendar-event-form" onSubmit={submitEvent} aria-label={editingEventId ? "Edit event" : "Add event"}>
          <div className="surface-head">
            <div>
              <div className="eyebrow">{editingEventId ? "EDIT EVENT" : "NEW EVENT"}</div>
              <h3>{editingEventId ? "Edit this event" : "Add an event to Google Calendar"}</h3>
            </div>
            <button type="button" className="icon-quiet" onClick={() => { setEventFormOpen(false); setEditingEventId(null); }} aria-label="Close form"><X size={16} /></button>
          </div>
          <div className="people-form-grid">
            <label className="people-form-wide">Title
              <input autoFocus required value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="e.g. Dentist, Team call, Flight to Delhi" maxLength={200} />
            </label>
            <label>Date
              <DatePicker ariaLabel="Event date" required value={eventDate} onChange={setEventDate} />
            </label>
            <label className="calendar-allday-toggle">All day
              <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
            </label>
            {!allDay && (
              <>
                <label>Starts
                  <TimePicker ariaLabel="Event start time" required value={startTime} onChange={setStartTime} />
                </label>
                <label>Ends
                  <TimePicker ariaLabel="Event end time" required value={endTime} onChange={setEndTime} />
                </label>
              </>
            )}
            <label>Location (optional)
              <input value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} placeholder="Where is it?" maxLength={200} />
            </label>
            <label className="people-form-wide">Notes (optional)
              <input value={eventNotes} onChange={(e) => setEventNotes(e.target.value)} placeholder="Anything to remember" maxLength={1000} />
            </label>
          </div>
          <div className="dialog-actions">
            <button type="button" className="outline-button" onClick={() => { setEventFormOpen(false); setEditingEventId(null); }}>Cancel</button>
            <button type="submit" className="primary-button" disabled={savingEvent}>
              {savingEvent ? "Saving…" : editingEventId ? "Save changes" : "Add event"}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
