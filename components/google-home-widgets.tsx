"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, Check, Clock3, FileText, HardDrive, Mail, RefreshCw, ShieldCheck, Sparkles, SquareArrowOutUpRight } from "lucide-react";

type GoogleStatus = { connected: boolean; email: string | null; services: string[] };
type GoogleItem = {
  id?: string;
  title?: string;
  summary?: string;
  subject?: string;
  from?: string;
  snippet?: string;
  location?: string;
  status?: string;
  due?: string;
  name?: string;
  mimeType?: string;
  modifiedTime?: string;
  webViewLink?: string;
  start?: { dateTime?: string; date?: string };
};

const serviceNames = ["calendar", "gmail", "drive", "tasks", "sheets", "docs", "contacts"] as const;

function localDayKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
function eventStart(item: GoogleItem) {
  const value = item.start?.dateTime ?? (item.start?.date ? item.start.date + "T00:00:00" : "");
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}
function clockLabel(date: Date) {
  return date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}
function shortDate(value?: string) {
  if (!value) return "No date";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "No date";
}

type GoogleModule = "calendar" | "gmail" | "drive" | "tasks" | "sheets" | "docs" | "contacts";

export function GoogleHomeWidgets({ onOpenWorkspace }: { onOpenWorkspace: (module?: GoogleModule, itemId?: string) => void }) {
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [events, setEvents] = useState<GoogleItem[]>([]);
  const [emails, setEmails] = useState<GoogleItem[]>([]);
  const [files, setFiles] = useState<GoogleItem[]>([]);
  const [tasks, setTasks] = useState<GoogleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [completedIds, setCompletedIds] = useState<string[]>([]);

  const request = useCallback(async (url: string, init?: RequestInit) => {
    const response = await fetch(url, { cache: "no-store", ...init });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Google Workspace could not be reached.");
    return data;
  }, []);

  const refresh = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const connection = await request("/api/google/status") as GoogleStatus;
      setStatus(connection);
      if (!connection.connected) {
        setEvents([]); setEmails([]); setFiles([]); setTasks([]);
        return;
      }
      const available = new Set(connection.services ?? []);
      const jobs: Promise<void>[] = [];
      if (available.has("calendar")) jobs.push(request("/api/google/data?service=calendar&action=list").then(data => setEvents((data.items ?? []).slice(0, 30))).catch((e) => { setEvents([]); setError(e instanceof Error ? "Calendar: " + e.message : "Calendar could not load."); }));
      else setEvents([]);
      if (available.has("gmail")) jobs.push(request("/api/google/data?service=gmail&action=list&q=" + encodeURIComponent("is:unread in:inbox")).then(data => setEmails(data.messages ?? [])).catch((e) => { setEmails([]); setError(e instanceof Error ? "Gmail: " + e.message : "Gmail could not load."); }));
      else setEmails([]);
      if (available.has("drive")) jobs.push(request("/api/google/data?service=drive&action=list").then(data => setFiles((data.files ?? []).slice(0, 4))).catch((e) => { setFiles([]); setError(e instanceof Error ? "Drive: " + e.message : "Drive could not load."); }));
      else setFiles([]);
      if (available.has("tasks")) {
        jobs.push((async () => {
          const lists = await request("/api/google/data?service=tasks&action=lists");
          const first = (lists.items ?? [])[0];
          if (!first?.id) { setTasks([]); return; }
          const result = await request("/api/google/data?service=tasks&action=list&listId=" + encodeURIComponent(first.id));
          setTasks((result.items ?? []).filter((task: GoogleItem) => task.status !== "completed").slice(0, 6));
        })().catch((e) => { setTasks([]); setError(e instanceof Error ? "Google Tasks: " + e.message : "Google Tasks could not load."); }));
      } else setTasks([]);
      await Promise.all(jobs);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Google Workspace could not be loaded.");
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [request]);

  useEffect(() => { void refresh(); }, [refresh]);

  const todayEvents = useMemo(() => {
    const key = localDayKey();
    return events.map(item => ({ item, date: eventStart(item) })).filter(x => x.date && localDayKey(x.date) === key).sort((a, b) => a.date!.getTime() - b.date!.getTime()).slice(0, 3);
  }, [events]);
  const nextEvent = useMemo(() => events.map(item => ({ item, date: eventStart(item) })).filter(x => x.date && x.date.getTime() >= Date.now()).sort((a, b) => a.date!.getTime() - b.date!.getTime())[0], [events]);
  const urgentCount = emails.length + tasks.filter(task => task.due && new Date(task.due).getTime() < Date.now()).length;
  const connectedCount = status?.services?.length ?? 0;

  async function completeTask(task: GoogleItem) {
    const id = String(task.id ?? "");
    if (!id || completedIds.includes(id)) return;
    setCompletedIds(previous => [...previous, id]);
    try {
      const lists = await request("/api/google/data?service=tasks&action=lists");
      const listId = (lists.items ?? [])[0]?.id;
      if (!listId) throw new Error("Google Tasks list not found.");
      await request("/api/google/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ service: "tasks", action: "complete", listId, id, done: true }) });
      setTasks(previous => previous.filter(item => item.id !== id));
    } catch {
      setCompletedIds(previous => previous.filter(value => value !== id));
      setError("Could not update that Google Task. Open the full workspace to retry.");
    }
  }

  return <section className="google-home" aria-label="Google Workspace overview">
    <div className="google-home-head">
      <div className="google-home-title">
        <div className="google-home-symbol"><Sparkles size={16}/></div>
        <div><div className="google-home-eyebrow">CONNECTED WORKSPACE</div><h2>Everything in one place</h2><p>{status?.connected ? status.email || "Your Google account" : "Your Google apps, brought into your daily view."}</p></div>
      </div>
      <div className="google-home-actions">
        {status?.connected && <span className="google-home-status"><i/> {connectedCount} services connected</span>}
        <button type="button" className="google-home-refresh" onClick={() => void refresh(true)} disabled={loading || refreshing} aria-label="Refresh Google Workspace"><RefreshCw size={14}/></button>
        <button type="button" className="google-home-open" onClick={() => onOpenWorkspace()}>All Google apps <ArrowUpRight size={14}/></button>
      </div>
    </div>
    {error && <div className="google-home-error" role="status">{error}</div>}
    {!loading && status && !status.connected && <div className="google-home-connect"><div><b>Connect your Google account</b><span>Bring Gmail, Calendar, Drive and Tasks into this screen.</span></div><a href="/settings">Connect Google <ArrowUpRight size={14}/></a></div>}
    {!loading && status?.connected && connectedCount < serviceNames.length && <div className="google-home-partial"><ShieldCheck size={14}/> {connectedCount} of 7 Google services are authorised. <a href="/settings">Review connection</a></div>}
    {loading ? <div className="google-home-loading"><span/> Loading your Google workspace…</div> : status?.connected && <div className="google-home-grid">
      <article className="google-home-card google-home-agenda">
        <div className="google-home-card-head"><span className="google-home-app-icon agenda"><CalendarDays size={16}/></span><div><b>Today</b><small>Google Calendar</small></div><span className="google-home-count">{todayEvents.length}</span></div>
        {todayEvents.length ? todayEvents.map(({item,date}) => <button type="button" className="google-home-row" key={item.id} onClick={() => onOpenWorkspace("calendar", item.id)}><span className="google-home-time">{clockLabel(date!)}</span><span className="google-home-row-main"><b>{item.summary || "Untitled event"}</b><small>{item.location || (item.start?.date ? "All day" : "Calendar event")}</small></span></button>) : <div className="google-home-empty">No events scheduled for today.</div>}
        {nextEvent && <div className="google-home-card-foot"><Clock3 size={12}/> Next: {nextEvent.item.summary || "Calendar event"} · {shortDate(nextEvent.date!.toISOString())}</div>}
      </article>
      <article className="google-home-card google-home-inbox">
        <div className="google-home-card-head"><span className="google-home-app-icon inbox"><Mail size={16}/></span><div><b>Priority inbox</b><small>Unread Gmail messages</small></div><span className="google-home-count">{emails.length}</span></div>
        {emails.length ? emails.slice(0, 3).map(item => <button type="button" className="google-home-row" key={item.id} onClick={() => onOpenWorkspace("gmail", item.id)}><span className="google-home-unread-dot"/><span className="google-home-row-main"><b>{item.subject || "(no subject)"}</b><small>{item.from || item.snippet || "Unread message"}</small></span></button>) : <div className="google-home-empty">Your inbox is clear.</div>}
        <div className="google-home-card-foot"><Mail size={12}/> Unread messages that may need a reply</div>
      </article>
      <article className="google-home-card google-home-tasks">
        <div className="google-home-card-head"><span className="google-home-app-icon tasks"><Check size={16}/></span><div><b>Open tasks</b><small>Google Tasks</small></div><span className="google-home-count">{tasks.length}</span></div>
        {tasks.length ? tasks.slice(0, 3).map(item => <div className="google-home-row google-home-task-row" key={item.id}><button type="button" className="google-home-task-check" onClick={() => void completeTask(item)} aria-label={"Complete " + item.title}><Check size={12}/></button><button type="button" className="google-home-row-main google-home-open-item" onClick={() => onOpenWorkspace("tasks", item.id)}><b>{item.title || "Untitled task"}</b><small>{item.due ? "Due " + shortDate(item.due) : "No due date"}</small></button></div>) : <div className="google-home-empty">No open tasks in your default list.</div>}
        <div className="google-home-card-foot"><Check size={12}/> Complete a task without leaving the dashboard</div>
      </article>
      <article className="google-home-card google-home-drive">
        <div className="google-home-card-head"><span className="google-home-app-icon drive"><HardDrive size={16}/></span><div><b>Recent files</b><small>Google Drive · Docs · Sheets</small></div><span className="google-home-count">{files.length}</span></div>
        {files.length ? files.slice(0, 3).map(item => <a className="google-home-row google-home-file-row" key={item.id} href={item.webViewLink || "https://drive.google.com"} target="_blank" rel="noreferrer"><FileText size={14}/><span className="google-home-row-main"><b>{item.name || "Untitled file"}</b><small>{String(item.mimeType || "").includes("spreadsheet") ? "Google Sheets" : String(item.mimeType || "").includes("document") ? "Google Docs" : "Drive file"} · {shortDate(item.modifiedTime)}</small></span><SquareArrowOutUpRight size={12}/></a>) : <div className="google-home-empty">No recent files to show.</div>}
        <div className="google-home-card-foot"><HardDrive size={12}/> Latest files from your Google Drive</div>
      </article>
    </div>}
    {status?.connected && <div className="google-home-apps">{serviceNames.map(name => <button type="button" key={name} className={status.services.includes(name) ? "available" : "unavailable"} onClick={() => onOpenWorkspace(name)}>{name === "gmail" ? "Gmail" : name === "calendar" ? "Calendar" : name === "drive" ? "Drive" : name === "tasks" ? "Tasks" : name === "sheets" ? "Sheets" : name === "docs" ? "Docs" : "Contacts"}</button>)}</div>}
    {urgentCount > 0 && <div className="google-home-attention"><span className="google-home-attention-dot"/><b>{urgentCount} item{urgentCount === 1 ? "" : "s"} may need attention</b><span>{emails.length ? emails.length + " unread email" + (emails.length === 1 ? "" : "s") : ""}{emails.length && tasks.length ? " · " : ""}{tasks.filter(task => task.due && new Date(task.due).getTime() < Date.now()).length ? "Overdue Google Tasks" : ""}</span></div>}
  </section>;
}
