"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { CalendarDays, Mail, HardDrive, ListTodo, Sheet, FileText, Contact, Search, Plus, RefreshCw, ExternalLink, ArrowLeft, Send, Check, Clock3, X, ChevronRight, LoaderCircle } from "lucide-react";

type Module = "calendar" | "gmail" | "drive" | "tasks" | "sheets" | "docs" | "contacts";
// Google API payloads are dynamic JSON; keep the shape flexible at this boundary.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Item = Record<string, any>;
const modules: { id: Module; label: string; icon: typeof CalendarDays; subtitle: string }[] = [
  { id: "calendar", label: "Calendar", icon: CalendarDays, subtitle: "Upcoming events and scheduling" },
  { id: "gmail", label: "Gmail", icon: Mail, subtitle: "Inbox, search and messages" },
  { id: "drive", label: "Drive", icon: HardDrive, subtitle: "Files and previews" },
  { id: "tasks", label: "Tasks", icon: ListTodo, subtitle: "Lists and task progress" },
  { id: "sheets", label: "Sheets", icon: Sheet, subtitle: "Spreadsheets" },
  { id: "docs", label: "Docs", icon: FileText, subtitle: "Documents" },
  { id: "contacts", label: "Contacts", icon: Contact, subtitle: "People and contact details" },
];
const inputStyle: React.CSSProperties = { width: "100%", background: "rgba(255,255,255,.045)", color: "inherit", border: "1px solid var(--line,rgba(255,255,255,.12))", borderRadius: 10, padding: "11px 12px", outline: "none", minWidth: 0 };
const buttonStyle: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, border: "1px solid var(--line,rgba(255,255,255,.14))", borderRadius: 10, padding: "9px 12px", background: "rgba(255,255,255,.06)", color: "inherit", cursor: "pointer", fontSize: 12, fontWeight: 600 };
const muted: React.CSSProperties = { opacity: .58, fontSize: 12 };

function decodeBody(data?: string, mimeType = "text/plain") {
  if (!data) return "";
  try {
    const normalized = data.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(data.length / 4) * 4, "=");
    const binary = atob(normalized);
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (!mimeType.toLowerCase().includes("html") && !/<(?:html|body|div|p|table|style|script)\\b/i.test(decoded)) return decoded;
    const documentNode = new DOMParser().parseFromString(decoded, "text/html");
    documentNode.querySelectorAll("script,style,head,meta,link,iframe,object").forEach(node => node.remove());
    documentNode.querySelectorAll("br").forEach(node => node.replaceWith(documentNode.createTextNode("\\n")));
    documentNode.querySelectorAll("p,div,section,article,tr,li,h1,h2,h3").forEach(node => node.append(documentNode.createTextNode("\\n")));
    return (documentNode.body.textContent ?? "").replace(/\\u00a0/g, " ").replace(/[ \\t]+\\n/g, "\\n").replace(/\\n{3,}/g, "\\n\\n").trim();
  } catch { return ""; }
}
function messageBody(payload: Item) {
  const parts: Item[] = [];
  const visit = (part: Item) => { parts.push(part); (part.parts ?? []).forEach(visit); };
  visit(payload);
  const plain = parts.find(part => part.mimeType === "text/plain" && part.body?.data);
  const html = parts.find(part => part.mimeType === "text/html" && part.body?.data);
  const fallback = parts.find(part => part.body?.data);
  return plain ? decodeBody(plain.body.data, "text/plain") : html ? decodeBody(html.body.data, "text/html") : fallback ? decodeBody(fallback.body.data, fallback.mimeType) : "";
}
function textFromDoc(content: Item[] = []): string {
  return content.map(node => {
    const parts = node.paragraph?.elements?.map((e: Item) => e.textRun?.content ?? "").join("") ?? "";
    const table = node.table?.tableRows?.map((r: Item) => r.tableCells?.map((c: Item) => textFromDoc(c.content)).join(" | ")).join("\n") ?? "";
    return parts + table + textFromDoc(node.tableOfContents?.content);
  }).join("");
}
function dateLabel(value?: string) {
  if (!value) return "No date";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export default function GoogleCommandCentre() {
  const [pendingItemId, setPendingItemId] = useState<string | null>(() => typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("item"));
  const [active, setActive] = useState<Module>(() => {
    if (typeof window === "undefined") return "calendar";
    const requested = new URLSearchParams(window.location.search).get("module");
    return modules.some(module => module.id === requested) ? requested as Module : "calendar";
  });
  const [items, setItems] = useState<Item[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [selected, setSelected] = useState<Item | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showComposer, setShowComposer] = useState(false);
  const [detail, setDetail] = useState<Item | null>(null);
  const [taskLists, setTaskLists] = useState<Item[]>([]);
  const [taskListId, setTaskListId] = useState("@default");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [allDay, setAllDay] = useState(false);
  const [form, setForm] = useState({ title: "", to: "", subject: "", message: "", start: "", end: "", location: "", due: "" });

  const current = modules.find(m => m.id === active)!;
  const api = useCallback(async (params: Record<string, string>) => {
    const search = new URLSearchParams(params);
    const response = await fetch("/api/google/data?" + search.toString(), { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Google Workspace request failed.");
    return data;
  }, []);
  const load = useCallback(async (module: Module, search = query) => {
    setLoading(true); setError(""); setSelected(null); setDetail(null); setNextPageToken(null);
    try {
      if (module === "tasks") {
        const lists = await api({ service: "tasks", action: "lists" });
        const available = lists.items ?? [];
        setTaskLists(available);
        const chosen = available.find((x: Item) => x.id === taskListId)?.id ?? available[0]?.id ?? "@default";
        setTaskListId(chosen);
        const result = await api({ service: "tasks", action: "list", listId: chosen });
        setItems(result.items ?? []); setNextPageToken(result.nextPageToken ?? null);
      } else if (module === "gmail") {
        const result = await api({ service: "gmail", action: "list", ...(search.trim() ? { q: search.trim() } : {}) });
        setItems(result.messages ?? []); setNextPageToken(result.nextPageToken ?? null);
      } else if (module === "contacts") {
        const result = await api({ service: "contacts", action: "list", ...(search.trim() ? { q: search.trim() } : {}) });
        setItems(result.results ?? []); setNextPageToken(result.nextPageToken ?? null);
      } else {
        const result = await api({ service: module, action: "list", ...(search.trim() ? { q: search.trim() } : {}) });
        setItems(module === "calendar" ? result.items ?? [] : result.files ?? []); setNextPageToken(result.nextPageToken ?? null);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load Google data."); setItems([]); }
    finally { setLoading(false); }
  }, [api, query, taskListId]);

  useEffect(() => { void load(active, ""); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = useMemo(() => items, [items]);

  async function loadMore() {
    if (!nextPageToken || loading) return;
    setLoading(true); setError("");
    try {
      const params: Record<string, string> = { service: active, action: "list", pageToken: nextPageToken };
      if (active === "tasks") params.listId = taskListId;
      if (active !== "tasks" && query.trim()) params.q = query.trim();
      const result = await api(params);
      const pageItems = active === "calendar" ? result.items ?? []
        : active === "gmail" ? result.messages ?? []
        : active === "contacts" ? result.results ?? []
        : active === "tasks" ? result.items ?? []
        : result.files ?? [];
      setItems(currentItems => [...currentItems, ...pageItems]);
      setNextPageToken(result.nextPageToken ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load more Google data.");
    } finally {
      setLoading(false);
    }
  }

  async function openItem(item: Item) {
    setSelected(item); setDetail(null);
    try {
      if (active === "gmail") {
        const result = await api({ service: "gmail", action: "read", id: item.id });
        const payload = result.payload ?? {};
        const headers = Object.fromEntries((payload.headers ?? []).map((h: Item) => [String(h.name).toLowerCase(), h.value]));
        setDetail({ ...item, ...headers, body: messageBody(payload) || result.snippet || "This message has no readable text content.", threadId: result.threadId, messageId: result.id });
      } else if (active === "docs") {
        const result = await api({ service: "docs", action: "read", id: item.id });
        setDetail({ ...item, body: textFromDoc(result.body?.content ?? []) });
      } else if (active === "sheets") {
        const result = await api({ service: "sheets", action: "read", id: item.id });
        setDetail({ ...item, body: result });
      } else if (active === "drive") {
        const result = await api({ service: "drive", action: "get", id: item.id });
        const mimeType = String(result.mimeType ?? item.mimeType ?? "");
        const previewable = mimeType.startsWith("text/") || mimeType.startsWith("image/") ||
          mimeType === "application/pdf" || mimeType === "application/vnd.google-apps.document";
        const preview = previewable
          ? await api({ service: "drive", action: "preview", id: item.id, mimeType })
          : null;
        setDetail({ ...item, ...result, preview });
      } else setDetail(item);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not open item."); }
  }

  useEffect(() => {
    if (!pendingItemId || loading) return;
    const target = items.find(item => item.id === pendingItemId);
    if (target) {
      setPendingItemId(null);
      void openItem(target);
    }
  }, [items, loading, pendingItemId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function post(payload: Item) {
    const response = await fetch("/api/google/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Google action failed.");
    return data;
  }
  async function submit() {
    setLoading(true); setError(""); setNotice("");
    try {
      if (active === "calendar") {
        if (!form.title || !form.start || !form.end) throw new Error("Add an event title, start and end time.");
        const event = {
          summary: form.title,
          location: form.location,
          start: allDay ? { date: form.start } : { dateTime: new Date(form.start).toISOString() },
          end: allDay ? { date: form.end } : { dateTime: new Date(form.end).toISOString() },
        };
        await post(editingId
          ? { service: "calendar", action: "update", id: editingId, event }
          : { service: "calendar", action: "create", event });
        setNotice(editingId ? "Calendar event updated." : "Event added to Google Calendar.");
        setEditingId(null);
      } else if (active === "gmail") {
        await post({ service: "gmail", action: "send", to: form.to, subject: form.subject, message: form.message });
        setNotice("Email sent.");
      } else if (active === "tasks") {
        if (!form.title.trim()) throw new Error("Enter a task title.");
        await post({ service: "tasks", action: "create", listId: taskListId, title: form.title, due: form.due || undefined });
        setNotice("Task created.");
      }
      setForm({ title: "", to: "", subject: "", message: "", start: "", end: "", location: "", due: "" }); setAllDay(false);
      setShowComposer(false); await load(active);
    } catch (e) { setError(e instanceof Error ? e.message : "Action could not be completed."); }
    finally { setLoading(false); }
  }
  async function changeTaskList(id: string) {
    setTaskListId(id); setLoading(true); setError(""); setNextPageToken(null);
    try { const result = await api({ service: "tasks", action: "list", listId: id }); setItems(result.items ?? []); setNextPageToken(result.nextPageToken ?? null); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load this task list."); }
    finally { setLoading(false); }
  }
  async function completeTask(item: Item) {
    try { await post({ service: "tasks", action: "complete", listId: taskListId, id: item.id, done: item.status !== "completed" }); await load("tasks"); setNotice(item.status === "completed" ? "Task reopened." : "Task completed."); }
    catch (e) { setError(e instanceof Error ? e.message : "Task update failed."); }
  }
  async function reply() {
    if (!detail) return;
    setLoading(true);
    try {
      await post({ service: "gmail", action: "reply", to: String(detail.from ?? "").match(/<([^>]+)>/)?.[1] ?? detail.from, subject: String(detail.subject ?? "").startsWith("Re:") ? detail.subject : "Re: " + detail.subject, message: form.message, threadId: detail.threadId, replyTo: detail["message-id"] });
      setNotice("Reply sent."); setForm(v => ({ ...v, message: "" })); setSelected(null); setDetail(null); await load("gmail");
    } catch (e) { setError(e instanceof Error ? e.message : "Reply could not be sent."); }
    finally { setLoading(false); }
  }

  const titleOf = (item: Item) => active === "calendar" ? item.summary || "Untitled event" : active === "gmail" ? item.subject || "(no subject)" : active === "tasks" ? item.title : active === "contacts" ? item.names?.[0]?.displayName || item.emailAddresses?.[0]?.value || "Unnamed contact" : item.name || "Untitled";
  const subtitleOf = (item: Item) => active === "calendar" ? dateLabel(item.start?.dateTime ?? item.start?.date) : active === "gmail" ? (item.from || item.snippet || "") : active === "tasks" ? (item.due ? dateLabel(item.due) : item.notes || "No due date") : active === "contacts" ? item.emailAddresses?.[0]?.value ?? item.phoneNumbers?.[0]?.value ?? "" : dateLabel(item.modifiedTime);
  const canCreate = active === "calendar" || active === "gmail" || active === "tasks";

  return <main className="google-command-centre">
    <style jsx global>{`
      .google-command-centre{max-width:1440px;margin:0 auto;padding:28px 30px 48px;color:var(--text,inherit);min-height:100vh}
      .gcc-top{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:22px}.gcc-heading{display:flex;align-items:center;gap:12px}.gcc-mark{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;background:rgba(130,150,255,.14);border:1px solid rgba(150,165,255,.2)}
      .gcc-heading h1{font-size:22px;letter-spacing:-.7px;margin:0}.gcc-heading p{font-size:12px;opacity:.58;margin:4px 0 0}
      .gcc-layout{display:grid;grid-template-columns:190px minmax(0,1fr);gap:16px;min-height:calc(100vh - 145px)}
      .gcc-nav,.gcc-panel,.gcc-detail{border:1px solid var(--line,rgba(255,255,255,.1));background:var(--surface,rgba(255,255,255,.035));border-radius:17px;min-width:0}
      .gcc-nav{padding:9px;height:max-content;position:sticky;top:18px}.gcc-nav button{display:flex;align-items:center;gap:10px;width:100%;padding:11px;border:0;background:transparent;color:inherit;border-radius:10px;text-align:left;font-size:12px;cursor:pointer;opacity:.72}.gcc-nav button.active{background:rgba(140,155,255,.14);opacity:1;font-weight:650}.gcc-nav button span{flex:1}
      .gcc-panel{overflow:hidden}.gcc-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 20px;border-bottom:1px solid var(--line,rgba(255,255,255,.1))}.gcc-panel-head h2{font-size:16px;margin:0}.gcc-panel-head p{font-size:11px;opacity:.56;margin:4px 0 0}
      .gcc-tools{display:flex;align-items:center;gap:8px}.gcc-search{position:relative;width:min(290px,34vw)}.gcc-search input{padding-left:34px!important}.gcc-search svg{position:absolute;left:11px;top:50%;transform:translateY(-50%);opacity:.5}
      .gcc-content{display:grid;grid-template-columns:minmax(260px,.82fr) minmax(0,1.18fr);min-height:520px}.gcc-list{padding:8px;border-right:1px solid var(--line,rgba(255,255,255,.1));max-height:calc(100vh - 250px);overflow:auto}.gcc-item{display:flex;align-items:flex-start;gap:10px;width:100%;text-align:left;padding:13px 11px;border:0;border-radius:11px;background:transparent;color:inherit;cursor:pointer}.gcc-item:hover,.gcc-item.active{background:rgba(140,155,255,.1)}.gcc-item-main{min-width:0;flex:1}.gcc-item b{display:block;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gcc-item small{display:block;font-size:11px;opacity:.55;margin-top:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gcc-empty{padding:28px 18px;text-align:center;opacity:.55;font-size:12px}
      .gcc-detail{margin:12px;border-radius:13px;padding:20px;align-self:start;min-height:260px}.gcc-detail h3{font-size:17px;margin:0 0 8px}.gcc-detail p{font-size:12px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}.gcc-detail-meta{font-size:11px;opacity:.55;margin:0 0 18px}.gcc-form{display:grid;gap:10px;margin-top:14px}.gcc-form label{font-size:11px;opacity:.7;display:grid;gap:6px}.gcc-form textarea{min-height:130px;resize:vertical}.gcc-error,.gcc-notice{padding:10px 13px;font-size:12px;border-radius:10px;margin:12px 18px}.gcc-error{background:rgba(255,90,90,.1);color:#ff9a9a}.gcc-notice{background:rgba(80,190,130,.1);color:#79d7a2}.gcc-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:50px;opacity:.6;font-size:12px}.gcc-pill{font-size:10px;padding:4px 7px;border-radius:6px;background:rgba(255,255,255,.07);opacity:.7}
      @media(max-width:850px){.google-command-centre{padding:18px 12px 32px}.gcc-layout{grid-template-columns:1fr;min-height:auto}.gcc-nav{position:static;display:flex;overflow:auto;gap:3px}.gcc-nav button{width:auto;white-space:nowrap;padding:9px}.gcc-nav button span{display:none}.gcc-content{grid-template-columns:1fr}.gcc-list{border-right:0;border-bottom:1px solid var(--line,rgba(255,255,255,.1));max-height:38vh}.gcc-detail{margin:10px}.gcc-search{width:min(190px,38vw)}.gcc-panel-head{padding:14px}.gcc-panel-head p{display:none}}
      @media(max-width:520px){.gcc-top{align-items:flex-start}.gcc-heading h1{font-size:18px}.gcc-tools{gap:5px}.gcc-tools button{padding:8px}.gcc-search{width:42vw}.gcc-content{min-height:400px}}
    `}</style>
    <header className="gcc-top">
      <div className="gcc-heading"><div className="gcc-mark"><current.icon size={20}/></div><div><h1>Google Command Centre</h1><p>One workspace for your Google account</p></div></div>
      <button style={buttonStyle} onClick={() => { window.location.href = "/settings"; }}><ArrowLeft size={14}/> Settings</button>
    </header>
    <div className="gcc-layout">
      <nav className="gcc-nav" aria-label="Google Workspace modules">
        {modules.map(m => <button key={m.id} className={active === m.id ? "active" : ""} onClick={() => { setActive(m.id); setQuery(""); setShowComposer(false); window.history.replaceState(null, "", "/workspace?module=" + m.id); }}><m.icon size={16}/><span>{m.label}</span>{active === m.id && <ChevronRight size={13}/>}</button>)}
      </nav>
      <section className="gcc-panel">
        <div className="gcc-panel-head">
          <div><h2>{current.label}</h2><p>{current.subtitle}</p></div>
          <div className="gcc-tools">
            <div className="gcc-search"><Search size={14}/><input aria-label={"Search " + current.label} style={inputStyle} placeholder="Search…" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void load(active, query); }}/></div>
            <button style={buttonStyle} aria-label="Refresh" onClick={() => void load(active)}><RefreshCw size={14}/></button>
            {canCreate && <button style={{ ...buttonStyle, background: "rgba(130,150,255,.16)" }} onClick={() => { setSelected(null); setDetail(null); setEditingId(null); setForm({ title: "", to: "", subject: "", message: "", start: "", end: "", location: "", due: "" }); setShowComposer(true); }}><Plus size={14}/><span>{active === "gmail" ? "Compose" : "New"}</span></button>}
          </div>
        </div>
        {error && <div className="gcc-error" role="alert">{error}{error.toLowerCase().includes("connect google") && <> <a href="/settings" style={{ textDecoration: "underline" }}>Open Settings</a></>}</div>}
        {notice && <div className="gcc-notice" role="status">{notice}</div>}
        <div className="gcc-content">
          <div className="gcc-list">
            {loading ? <div className="gcc-loading"><LoaderCircle size={16} className="animate-spin"/> Loading Google data…</div> : filtered.length === 0 ? <div className="gcc-empty">Nothing to show here yet.</div> : filtered.map((item, index) => {
              const title = titleOf(item);
              const subtitle = subtitleOf(item);
              const isDone = active === "tasks" && item.status === "completed";
              return <div key={item.id ?? index} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <button className={"gcc-item " + (selected?.id === item.id ? "active" : "")} style={{ flex: 1, minWidth: 0 }} onClick={() => void openItem(item)}>
                  {active === "tasks" ? <span className="gcc-pill">{isDone ? "Done" : "Open"}</span> : active === "calendar" ? <Clock3 size={15} style={{ opacity: .55, marginTop: 1 }}/> : active === "gmail" ? <Mail size={15} style={{ opacity: .55, marginTop: 1 }}/> : active === "contacts" ? <Contact size={15} style={{ opacity: .55, marginTop: 1 }}/> : <FileText size={15} style={{ opacity: .55, marginTop: 1 }}/>}
                  <span className="gcc-item-main"><b style={{ textDecoration: isDone ? "line-through" : "none" }}>{title}</b><small>{subtitle}</small></span>
                </button>
                {active === "tasks" && <button style={{ ...buttonStyle, padding: 7, marginRight: 4 }} aria-label={isDone ? "Reopen task" : "Complete task"} onClick={() => void completeTask(item)}><Check size={14}/></button>}
              </div>;
            })}
            {nextPageToken && <button style={{ ...buttonStyle, width: "calc(100% - 16px)", margin: "8px" }} disabled={loading} onClick={() => void loadMore()}>{loading ? "Loading…" : "Load more"}</button>}
          </div>
          <div className="gcc-detail">
            {showComposer ? <><h3>{active === "gmail" ? "New email" : active === "calendar" ? (editingId ? "Edit event" : "Create event") : "Create task"}</h3>
              <div className="gcc-form">
                {active === "gmail" ? <><label>To<input style={inputStyle} type="email" value={form.to} onChange={e => setForm(v => ({ ...v, to: e.target.value }))}/></label><label>Subject<input style={inputStyle} value={form.subject} onChange={e => setForm(v => ({ ...v, subject: e.target.value }))}/></label><label>Message<textarea style={inputStyle} value={form.message} onChange={e => setForm(v => ({ ...v, message: e.target.value }))}/></label></> : active === "calendar" ? <><label>Event title<input style={inputStyle} value={form.title} onChange={e => setForm(v => ({ ...v, title: e.target.value }))}/></label><label style={{ display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" checked={allDay} onChange={e => { const enabled = e.target.checked; setAllDay(enabled); setForm(v => ({ ...v, start: enabled ? v.start.slice(0,10) : v.start ? v.start.slice(0,10) + "T09:00" : "", end: enabled ? v.end.slice(0,10) : v.end ? v.end.slice(0,10) + "T10:00" : "" })); }}/> All-day event</label><label>Starts<input style={inputStyle} type={allDay ? "date" : "datetime-local"} value={form.start} onChange={e => setForm(v => ({ ...v, start: e.target.value }))}/></label><label>Ends<input style={inputStyle} type={allDay ? "date" : "datetime-local"} value={form.end} onChange={e => setForm(v => ({ ...v, end: e.target.value }))}/></label><label>Location (optional)<input style={inputStyle} value={form.location} onChange={e => setForm(v => ({ ...v, location: e.target.value }))}/></label></> : <><label>Task title<input style={inputStyle} value={form.title} onChange={e => setForm(v => ({ ...v, title: e.target.value }))}/></label><label>Due date (optional)<input style={inputStyle} type="date" value={form.due} onChange={e => setForm(v => ({ ...v, due: e.target.value }))}/></label><label>Task list<select style={inputStyle} value={taskListId} onChange={e => void changeTaskList(e.target.value)}>{taskLists.map(l => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label></>}
                <div style={{ display: "flex", gap: 8 }}><button style={{ ...buttonStyle, background: "rgba(130,150,255,.16)" }} disabled={loading} onClick={() => void submit()}><Send size={13}/>{active === "gmail" ? "Send" : "Save"}</button><button style={buttonStyle} onClick={() => setShowComposer(false)}><X size={13}/> Cancel</button></div>
              </div>
            </> : detail ? <><h3>{detail.subject ?? detail.summary ?? detail.name ?? detail.title ?? titleOf(detail)}</h3><div className="gcc-detail-meta">{detail.from ?? detail.date ?? dateLabel(detail.start?.dateTime ?? detail.modifiedTime)}</div>
                {active === "gmail" ? <><p><b>From:</b> {detail.from}</p><p><b>To:</b> {detail.to}</p><p>{detail.body}</p><div className="gcc-form"><label>Reply<textarea style={inputStyle} value={form.message} onChange={e => setForm(v => ({ ...v, message: e.target.value }))}/></label><button style={buttonStyle} disabled={loading || !form.message.trim()} onClick={() => void reply()}><Send size={13}/> Reply</button></div></> : active === "calendar" ? <><p>{detail.location ?? "No location"}</p><p>{dateLabel(detail.start?.dateTime ?? detail.start?.date)} – {dateLabel(detail.end?.dateTime ?? detail.end?.date)}</p><button style={buttonStyle} onClick={() => { const local = (v?: string) => v ? new Date(v).toISOString().slice(0,16) : ""; setEditingId(detail.id); setAllDay(Boolean(detail.start?.date && !detail.start?.dateTime)); setForm(v => ({ ...v, title: detail.summary ?? "", location: detail.location ?? "", start: detail.start?.date ?? local(detail.start?.dateTime), end: detail.end?.date ?? local(detail.end?.dateTime) })); setShowComposer(true); }}>Edit event</button></> : active === "docs" ? <><p>{detail.body || "This document is empty."}</p><a href={"https://docs.google.com/document/d/" + detail.documentId + "/edit"} target="_blank" rel="noreferrer" style={{ textDecoration: "underline", fontSize: 12 }}>Open in Google Docs <ExternalLink size={12}/></a></> : active === "sheets" ? <><p>{detail.properties?.title}</p>{detail.sheets?.[0]?.data?.[0]?.rowData && <div style={{ overflow: "auto", maxHeight: 360, margin: "12px 0" }}><table style={{ borderCollapse: "collapse", fontSize: 11, width: "100%" }}><tbody>{detail.sheets[0].data[0].rowData.map((row: Item, ri: number) => <tr key={ri}>{(row.values ?? []).map((cell: Item, ci: number) => <td key={ci} style={{ border: "1px solid var(--line,rgba(255,255,255,.12))", padding: "6px 8px", minWidth: 70 }}>{cell.formattedValue ?? ""}</td>)}</tr>)}</tbody></table></div>}<a href={"https://docs.google.com/spreadsheets/d/" + detail.spreadsheetId + "/edit"} target="_blank" rel="noreferrer" style={{ textDecoration: "underline", fontSize: 12 }}>Open spreadsheet <ExternalLink size={12}/></a></> : active === "drive" ? <><p>{detail.description || detail.mimeType}</p><p style={muted}>Modified {dateLabel(detail.modifiedTime)}</p>{detail.preview?.contentBase64 && detail.preview.mimeType?.startsWith("image/") && <Image alt={detail.name} src={"data:" + detail.preview.mimeType + ";base64," + detail.preview.contentBase64} width={640} height={360} unoptimized style={{ width: "100%", height: "auto", maxHeight: 360, objectFit: "contain", borderRadius: 10, margin: "10px 0" }}/>}{detail.preview?.contentBase64 && detail.preview.mimeType?.startsWith("application/pdf") && <iframe title="File preview" src={"data:application/pdf;base64," + detail.preview.contentBase64} style={{ width: "100%", height: 420, border: 0, borderRadius: 8 }}/>}{detail.preview?.contentBase64 && detail.preview.mimeType?.startsWith("text/") && <pre style={{ whiteSpace: "pre-wrap", fontSize: 11, maxHeight: 300, overflow: "auto" }}>{decodeBody(detail.preview.contentBase64)}</pre>}{detail.webViewLink && <a href={detail.webViewLink} target="_blank" rel="noreferrer" style={{ textDecoration: "underline", fontSize: 12 }}>Open in Google Drive <ExternalLink size={12}/></a>}</> : <p>{detail.location ?? detail.description ?? detail.notes ?? " "}</p>}</>
              : selected ? <><h3>{titleOf(selected)}</h3><div className="gcc-detail-meta">{subtitleOf(selected)}</div><p>{selected.description ?? selected.location ?? selected.notes ?? selected.snippet ?? "Select an item to see its details."}</p>{active === "calendar" && <>{selected.htmlLink && <a href={selected.htmlLink} target="_blank" rel="noreferrer" style={{ textDecoration: "underline", fontSize: 12 }}>Open in Calendar <ExternalLink size={12}/></a>}<div style={{ marginTop: 16 }}><button style={buttonStyle} onClick={() => { const local = (v?: string) => v ? new Date(v).toISOString().slice(0,16) : ""; setEditingId(selected.id); setAllDay(Boolean(selected.start?.date && !selected.start?.dateTime)); setForm(v => ({ ...v, title: selected.summary ?? "", location: selected.location ?? "", start: selected.start?.date ?? local(selected.start?.dateTime), end: selected.end?.date ?? local(selected.end?.dateTime) })); setShowComposer(true); }}>Edit event</button></div></>}</>
              : <div className="gcc-empty" style={{ paddingTop: 70 }}>Select an item to view details{canCreate ? ", or create something new." : "."}</div>}
          </div>
        </div>
      </section>
    </div>
  </main>;
}
