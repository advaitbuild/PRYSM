"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { readCache, writeCache } from "@/lib/swr-cache";
import { ArrowUpRight, CalendarDays, Check, ChevronDown, Clock3, FileText, HardDrive, Mail, Moon, RefreshCw, ShieldCheck, Sparkles, SquareArrowOutUpRight } from "lucide-react";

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

export type GoogleHomeSummary = { unread: number; failures: number; eventsToday: number; connected: boolean };
export type NeedsYouTask = { id: string; title: string; area: string };

export function GoogleHomeWidgets({ onOpenWorkspace, overdueTasks = [], onCompleteTask, onSummary }: {
  onOpenWorkspace: (module?: GoogleModule, itemId?: string) => void;
  overdueTasks?: NeedsYouTask[];
  onCompleteTask?: (id: string) => void;
  onSummary?: (summary: GoogleHomeSummary) => void;
}) {
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [events, setEvents] = useState<GoogleItem[]>([]);
  const [emails, setEmails] = useState<GoogleItem[]>([]);
  const [files, setFiles] = useState<GoogleItem[]>([]);
  const [tasks, setTasks] = useState<GoogleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [appsOpen, setAppsOpen] = useState(false);
  const [expandedFailureId, setExpandedFailureId] = useState<string | null>(null);
  const [snoozedIds, setSnoozedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem("prysm-snoozed-emails");
      const parsed = raw ? JSON.parse(raw) as Record<string, number> : {};
      return Object.entries(parsed).filter(([, until]) => until > Date.now()).map(([id]) => id);
    } catch { return []; }
  });
  const snoozeEmail = (id: string) => {
    setSnoozedIds(previous => [...previous, id]);
    try {
      const raw = window.localStorage.getItem("prysm-snoozed-emails");
      const parsed = raw ? JSON.parse(raw) as Record<string, number> : {};
      parsed[id] = Date.now() + 24 * 60 * 60 * 1000;
      window.localStorage.setItem("prysm-snoozed-emails", JSON.stringify(parsed));
    } catch { /* snooze still applies for this session */ }
  };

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
        writeCache("google-home", { status: connection, events: [], emails: [], files: [], tasks: [] });
        return;
      }
      const available = new Set(connection.services ?? []);
      let nextEvents: GoogleItem[] = [], nextEmails: GoogleItem[] = [], nextFiles: GoogleItem[] = [], nextTasks: GoogleItem[] = [];
      const jobs: Promise<void>[] = [];
      if (available.has("calendar")) jobs.push(request("/api/google/data?service=calendar&action=list").then(data => { nextEvents = (data.items ?? []).slice(0, 30); setEvents(nextEvents); }).catch((e) => { setError(e instanceof Error ? "Calendar: " + e.message : "Calendar could not load."); }));
      if (available.has("gmail")) jobs.push(request("/api/google/data?service=gmail&action=list&q=" + encodeURIComponent("is:unread in:inbox")).then(data => { nextEmails = data.messages ?? []; setEmails(nextEmails); }).catch((e) => { setError(e instanceof Error ? "Gmail: " + e.message : "Gmail could not load."); }));
      if (available.has("drive")) jobs.push(request("/api/google/data?service=drive&action=list").then(data => { nextFiles = (data.files ?? []).slice(0, 4); setFiles(nextFiles); }).catch((e) => { setError(e instanceof Error ? "Drive: " + e.message : "Drive could not load."); }));
      if (available.has("tasks")) {
        jobs.push((async () => {
          const lists = await request("/api/google/data?service=tasks&action=lists");
          const first = (lists.items ?? [])[0];
          if (!first?.id) { setTasks([]); return; }
          const result = await request("/api/google/data?service=tasks&action=list&listId=" + encodeURIComponent(first.id));
          nextTasks = (result.items ?? []).filter((task: GoogleItem) => task.status !== "completed").slice(0, 6);
          setTasks(nextTasks);
        })().catch((e) => { setError(e instanceof Error ? "Google Tasks: " + e.message : "Google Tasks could not load."); }));
      }
      await Promise.all(jobs);
      writeCache("google-home", { status: connection, events: nextEvents, emails: nextEmails, files: nextFiles, tasks: nextTasks });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Google Workspace could not be loaded.");
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [request]);

  useEffect(() => {
    const hit = readCache<{ status: GoogleStatus; events: GoogleItem[]; emails: GoogleItem[]; files: GoogleItem[]; tasks: GoogleItem[] }>("google-home", 3 * 60 * 1000);
    if (hit) {
      setStatus(hit.value.status); setEvents(hit.value.events); setEmails(hit.value.emails); setFiles(hit.value.files); setTasks(hit.value.tasks);
      setLoading(false);
      if (!hit.fresh) void refresh(true);
    } else void refresh();
  }, [refresh]);

  const todayEvents = useMemo(() => {
    const key = localDayKey();
    return events.map(item => ({ item, date: eventStart(item) })).filter(x => x.date && localDayKey(x.date) === key).sort((a, b) => a.date!.getTime() - b.date!.getTime()).slice(0, 3);
  }, [events]);
  const nextEvent = useMemo(() => events.map(item => ({ item, date: eventStart(item) })).filter(x => x.date && x.date.getTime() >= Date.now()).sort((a, b) => a.date!.getTime() - b.date!.getTime())[0], [events]);
  const connectedCount = status?.services?.length ?? 0;
  const visibleEmails = emails.filter(item => !snoozedIds.includes(String(item.id ?? "")));
  const isFailure = (item: GoogleItem) => /fail|error|broken|deployment|ci\b/i.test(String(item.subject ?? ""));
  const failureEmails = visibleEmails.filter(isFailure);
  const otherEmails = visibleEmails.filter(item => !isFailure(item));
  useEffect(() => {
    onSummary?.({ unread: visibleEmails.length, failures: failureEmails.length, eventsToday: todayEvents.length, connected: Boolean(status?.connected) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleEmails.length, failureEmails.length, todayEvents.length, status?.connected]);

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
        <div className="google-home-card-head"><span className="google-home-app-icon inbox"><Mail size={16}/></span><div><b>Priority inbox</b><small>Unread Gmail messages</small></div><span className="google-home-count">{visibleEmails.length}</span></div>
        {visibleEmails.length ? visibleEmails.slice(0, 3).map(item => <button type="button" className="google-home-row" key={item.id} onClick={() => onOpenWorkspace("gmail", item.id)}><span className="google-home-unread-dot"/><span className="google-home-row-main"><b>{item.subject || "(no subject)"}</b><small>{item.from || item.snippet || "Unread message"}</small></span></button>) : <div className="google-home-empty">Your inbox is clear.</div>}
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
    {status?.connected && (failureEmails.length > 0 || overdueTasks.length > 0 || otherEmails.length > 0) && <div className="needs-you" aria-label="Needs you">
      <div className="needs-you-head"><span className="eyebrow">NEEDS YOU</span><span>{failureEmails.length + overdueTasks.length + otherEmails.length} item{failureEmails.length + overdueTasks.length + otherEmails.length === 1 ? "" : "s"}, ranked</span></div>
      {failureEmails.slice(0, 3).map(item => <div className="needs-you-failure" key={"f" + item.id}>
        <div className="needs-you-row is-failure">
          <span className="needs-you-dot" aria-hidden="true"/>
          <span className="needs-you-main"><b>{item.subject || "(no subject)"}</b><small>{item.from || "Failure alert"}</small></span>
          <span className="needs-you-actions">
            <button type="button" aria-expanded={expandedFailureId === String(item.id ?? "")} onClick={() => setExpandedFailureId(previous => previous === String(item.id ?? "") ? null : String(item.id ?? ""))}>{expandedFailureId === String(item.id ?? "") ? "Hide logs" : "View logs"}</button>
            <button type="button" onClick={() => snoozeEmail(String(item.id ?? ""))}><Moon size={12}/> Snooze</button>
          </span>
        </div>
        {expandedFailureId === String(item.id ?? "") && <div className="needs-you-log">
          <p>{item.snippet || "No log excerpt in this alert. Open it in Gmail for the full failure details."}</p>
          <button type="button" onClick={() => onOpenWorkspace("gmail", item.id)}>Open full alert in Gmail <ArrowUpRight size={12}/></button>
        </div>}
      </div>)}
      {overdueTasks.slice(0, 3).map(task => <div className="needs-you-row is-overdue" key={"t" + task.id}>
        <span className="needs-you-dot" aria-hidden="true"/>
        <span className="needs-you-main"><b>{task.title}</b><small>Overdue · {task.area}</small></span>
        <span className="needs-you-actions">
          {onCompleteTask && <button type="button" onClick={() => onCompleteTask(task.id)}><Check size={12}/> Done</button>}
        </span>
      </div>)}
      {otherEmails.slice(0, 3).map(item => <div className="needs-you-row" key={"e" + item.id}>
        <span className="needs-you-dot" aria-hidden="true"/>
        <span className="needs-you-main"><b>{item.subject || "(no subject)"}</b><small>{item.from || item.snippet || "Unread message"}</small></span>
        <span className="needs-you-actions">
          <button type="button" onClick={() => onOpenWorkspace("gmail", item.id)}>Open</button>
          <button type="button" onClick={() => snoozeEmail(String(item.id ?? ""))}><Moon size={12}/> Snooze</button>
        </span>
      </div>)}
      {visibleEmails.length + overdueTasks.length > 6 && <div className="needs-you-more">+{visibleEmails.length + overdueTasks.length - Math.min(3, failureEmails.length) - Math.min(3, overdueTasks.length) - Math.min(3, otherEmails.length)} more in Gmail and Tasks</div>}
    </div>}
    {status?.connected && <div className="google-apps-menu-wrap">
      <button type="button" className="google-apps-toggle" aria-expanded={appsOpen} onClick={() => setAppsOpen(v => !v)}>
        Google apps · {connectedCount} connected <ChevronDown size={13} className={appsOpen ? "is-rotated" : ""}/>
      </button>
      {appsOpen && <div className="google-apps-menu" role="menu">
        {serviceNames.map(name => <button type="button" role="menuitem" key={name} className={status.services.includes(name) ? "available" : "unavailable"} onClick={() => onOpenWorkspace(name)}>
          <span>{name === "gmail" ? "Gmail" : name === "calendar" ? "Calendar" : name === "drive" ? "Drive" : name === "tasks" ? "Tasks" : name === "sheets" ? "Sheets" : name === "docs" ? "Docs" : "Contacts"}</span>
          <small>{status.services.includes(name) ? "Connected" : "Not connected"}</small>
        </button>)}
        <button type="button" role="menuitem" className="google-apps-all" onClick={() => onOpenWorkspace()}>All Google apps <ArrowUpRight size={13}/></button>
      </div>}
    </div>}
  </section>;
}
