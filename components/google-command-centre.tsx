"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { CalendarDays, Mail, HardDrive, ListTodo, Sheet, FileText, Contact, Search, Plus, RefreshCw, ExternalLink, Send, Check, Clock3, X, LoaderCircle, ArrowUpRight } from "lucide-react";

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
const inputStyle: React.CSSProperties = { width: "100%", background: "var(--paper)", color: "inherit", border: "1px solid var(--line)", borderRadius: 10, padding: "11px 12px", outline: "none", minWidth: 0 };
const buttonStyle: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, border: "1px solid var(--line)", borderRadius: 10, padding: "9px 12px", background: "var(--surface-hover)", color: "inherit", cursor: "pointer", fontSize: 12, fontWeight: 600 };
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
  const [showAppPicker, setShowAppPicker] = useState(() => typeof window !== "undefined" && !new URLSearchParams(window.location.search).has("module"));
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
  const [connection, setConnection] = useState<{ connected: boolean; email: string | null; services: string[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/google/status", { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!cancelled && data) setConnection({ connected: Boolean(data.connected), email: data.email ?? null, services: data.services ?? [] }); })
      .catch(() => { /* status is decorative here; module views surface real errors */ });
    return () => { cancelled = true; };
  }, []);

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

  useEffect(() => { if (!showAppPicker) void load(active, ""); }, [active, showAppPicker]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const subtitleOf = (item: Item) => active === "calendar" ? dateLabel(item.start?.dateTime ?? item.start?.date) : active === "gmail" ? (item.snippet || "") : active === "tasks" ? (item.due ? dateLabel(item.due) : item.notes || "No due date") : active === "contacts" ? item.emailAddresses?.[0]?.value ?? item.phoneNumbers?.[0]?.value ?? "" : dateLabel(item.modifiedTime);
  const canCreate = active === "calendar" || active === "gmail" || active === "tasks";

  return <main className="google-command-centre">
    <style jsx global>{`
      .google-command-centre{--gcc-bg:var(--bg,#f5f4f1);--gcc-panel:var(--panel,#fff);--gcc-card:var(--surface-hover,#fbfaf8);--gcc-line:var(--line,#e7e4df);--gcc-text:var(--text,#292824);--gcc-muted:var(--muted,#77746e);--gcc-accent:var(--accent,#786b91);--gcc-accent-soft:var(--accent-soft,#efe9f4);--gcc-accent-strong:var(--accent-strong,#5c4a78);--gcc-brass:var(--brass,#a8854f);width:100%;max-width:none;height:100dvh;min-height:0;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;margin:0;padding:clamp(16px,2.2vw,30px) clamp(16px,2.6vw,38px) 18px;background:var(--gcc-bg);color:var(--gcc-text)}
      .google-command-centre *{box-sizing:border-box}
      .gcc-top{flex:none;margin-bottom:16px}
      .gcc-layout{display:flex;flex:1;min-height:0;min-width:0}
      .gcc-picker-wrap{flex:1;min-height:0;display:grid;place-items:center;overflow-y:auto;padding:12px 4px 28px}
      .gcc-picker{width:min(1020px,100%);margin:auto;text-align:center;animation:gcc-rise .5s cubic-bezier(.22,.8,.28,1) both}
      @keyframes gcc-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
      .gcc-picker-eyebrow{display:flex;align-items:center;justify-content:center;gap:14px;font-size:10px;font-weight:650;letter-spacing:.32em;text-transform:uppercase;color:var(--gcc-brass)}
      .gcc-picker-eyebrow:before,.gcc-picker-eyebrow:after{content:"";height:1px;width:44px;background:linear-gradient(90deg,transparent,var(--gcc-brass));opacity:.55}
      .gcc-picker-eyebrow:after{background:linear-gradient(90deg,var(--gcc-brass),transparent)}
      .gcc-picker h1{margin:14px 0 0;font-family:var(--serif,Georgia,serif);font-size:clamp(38px,5.4vw,58px);font-weight:560;letter-spacing:-.015em;line-height:1.05;color:var(--gcc-text)}
      .gcc-picker h1 em{font-style:italic;color:var(--gcc-brass)}
      .gcc-picker-sub{margin:14px auto 0;max-width:520px;font-size:13.5px;line-height:1.65;color:var(--gcc-muted)}
      .gcc-picker-status{display:inline-flex;align-items:center;gap:8px;margin-top:20px;padding:7px 14px;border:1px solid var(--gcc-line);border-radius:999px;background:var(--gcc-panel);font-size:11.5px;color:var(--gcc-muted)}
      .gcc-picker-status i{width:7px;height:7px;border-radius:50%;background:#7d9b76;box-shadow:0 0 0 3px color-mix(in srgb,#7d9b76 22%,transparent);flex:none}
      .gcc-picker-status.off i{background:var(--gcc-brass);box-shadow:0 0 0 3px color-mix(in srgb,var(--gcc-brass) 22%,transparent)}
      .gcc-picker-status b{color:var(--gcc-text);font-weight:650}
      .gcc-app-picker{display:flex;flex-wrap:wrap;justify-content:center;gap:14px;margin:38px auto 0;padding:0}
      .gcc-app-card{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:0;flex:0 1 228px;min-width:200px;padding:30px 22px 24px;border:1px solid var(--gcc-line);border-radius:18px;background:var(--gcc-panel);color:var(--gcc-text);cursor:pointer;font:inherit;box-shadow:0 8px 26px rgba(60,48,28,.05);transition:transform .22s ease,border-color .22s ease,box-shadow .22s ease,background .22s ease;animation:gcc-rise .55s cubic-bezier(.22,.8,.28,1) both}
      .gcc-app-card:hover{transform:translateY(-4px);border-color:color-mix(in srgb,var(--gcc-accent) 55%,var(--gcc-line));background:var(--gcc-card);box-shadow:0 18px 38px rgba(60,48,28,.10)}
      .gcc-app-card:focus-visible{outline:2px solid var(--gcc-accent);outline-offset:3px}
      .gcc-app-open{position:absolute;top:14px;right:14px;color:var(--gcc-muted);opacity:0;transform:translate(-3px,3px);transition:opacity .2s ease,transform .2s ease}
      .gcc-app-card:hover .gcc-app-open{opacity:.85;transform:none}
      .gcc-app-icon{width:54px;height:54px;display:grid;place-items:center;border-radius:50%;border:1px solid color-mix(in srgb,var(--gcc-accent) 28%,var(--gcc-line));background:var(--gcc-accent-soft);color:var(--gcc-accent-strong);flex:none;transition:transform .22s ease}
      .gcc-app-card:hover .gcc-app-icon{transform:scale(1.06)}
      .gcc-app-card strong{display:block;margin-top:16px;font-family:var(--serif,Georgia,serif);font-size:19px;font-weight:600;letter-spacing:.005em}
      .gcc-app-card small{display:block;margin-top:5px;color:var(--gcc-muted);font-size:11.5px;line-height:1.55}
      .gcc-app-state{display:inline-flex;align-items:center;gap:6px;margin-top:16px;padding-top:14px;border-top:1px solid color-mix(in srgb,var(--gcc-line) 70%,transparent);width:100%;justify-content:center;font-size:10px;font-weight:650;letter-spacing:.14em;text-transform:uppercase;color:var(--gcc-muted)}
      .gcc-app-state i{width:6px;height:6px;border-radius:50%;background:#7d9b76;flex:none}
      .gcc-app-state.off i{background:color-mix(in srgb,var(--gcc-muted) 55%,transparent)}
      @media(prefers-reduced-motion:reduce){.gcc-picker,.gcc-app-card{animation:none}.gcc-app-card,.gcc-app-icon{transition:none}}
      .gcc-panel,.gcc-detail{border:1px solid var(--gcc-line);background:var(--gcc-panel);color:var(--gcc-text);border-radius:15px;min-width:0;min-height:0}
      .gcc-panel{display:flex;flex-direction:column;overflow:hidden}
      .gcc-panel-head{flex:none;padding:14px 18px;border-bottom:1px solid var(--gcc-line)}
      .gcc-panel-head h2{font-size:15px;color:var(--gcc-text)}
      .gcc-panel-head p{color:var(--gcc-muted)}
      .gcc-content{display:grid;grid-template-columns:minmax(300px,.88fr) minmax(0,1.12fr);flex:1;min-height:0;overflow:hidden}
      .gcc-list{padding:8px;min-height:0;max-height:none;overflow-y:auto;overscroll-behavior:contain;border-right:1px solid var(--gcc-line);scrollbar-width:thin}
      .gcc-detail{margin:10px;padding:18px;align-self:stretch;max-height:calc(100% - 20px);overflow-y:auto;overscroll-behavior:contain;border-radius:12px;background:var(--gcc-card)}
      .gcc-detail h3{color:var(--gcc-text);font-size:16px;line-height:1.4}
      .gcc-detail p{color:var(--gcc-text);font-size:13px;line-height:1.7}
      .gcc-detail-meta{color:var(--gcc-muted)}
      .gcc-item{padding:11px 10px;border-radius:9px}
      .gcc-item:hover,.gcc-item.active{background:color-mix(in srgb,var(--gcc-accent) 10%,transparent)}
      .gcc-item b{color:var(--gcc-text);font-size:12px}
      .gcc-item small{color:var(--gcc-muted);font-size:11px;line-height:1.4;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
      .gcc-item-main{display:grid;gap:4px}
      .gcc-loading,.gcc-empty{color:var(--gcc-muted)}
      .gcc-search input{background:var(--gcc-card)!important;color:var(--gcc-text)!important;border-color:var(--gcc-line)!important}
      .gcc-tools button{background:var(--gcc-card)!important;color:var(--gcc-text)!important;border-color:var(--gcc-line)!important}
      .gcc-message-body{white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;font-size:13px;line-height:1.75;color:var(--gcc-text);padding:16px 0;border-top:1px solid var(--gcc-line);margin-top:14px;max-height:min(48vh,520px);overflow:auto;overscroll-behavior:contain}
      .gcc-mail-date{flex:none;color:var(--gcc-muted);font-size:10px;white-space:nowrap;padding:2px 4px}
      .gcc-error{background:#fff0ed;color:#a43f36}
      html[data-theme="dark"] .gcc-error{background:#3a2827;color:#f0aaa2}
      .gcc-notice{background:#eaf4ed;color:#39714b}
      html[data-theme="dark"] .gcc-notice{background:#26382c;color:#a8d3b1}
      @media(max-width:900px){.google-command-centre{height:auto;min-height:100dvh;overflow:visible;padding:16px 12px}.gcc-layout{display:block;flex:none;min-height:0}.gcc-picker-wrap{overflow:visible;padding:8px 0 22px}.gcc-app-picker{gap:11px;margin-top:30px}.gcc-app-card{flex-basis:calc(50% - 6px);min-width:150px;padding:24px 14px 19px}.gcc-content{grid-template-columns:1fr;flex:none;min-height:0;overflow:visible}.gcc-list{border-right:0;border-bottom:1px solid var(--gcc-line);max-height:42dvh;min-height:180px}.gcc-detail{margin:10px;max-height:none;min-height:220px}.gcc-search{width:min(190px,38vw)}.gcc-panel-head{padding:12px}.gcc-panel-head p{display:none}}
      @media(max-width:430px){.gcc-app-card{flex-basis:100%;max-width:320px}.gcc-picker h1{font-size:36px}}
      @media(max-width:560px){.gcc-top{align-items:flex-start}.gcc-heading h1{font-size:18px}.gcc-tools{gap:5px}.gcc-tools button{padding:8px}.gcc-search{width:38vw}.gcc-panel-head{align-items:flex-start;flex-direction:column}.gcc-tools{width:100%}.gcc-search{flex:1;width:auto}.gcc-message-body{max-height:55dvh}}
      .gcc-back-apps{align-self:flex-start;margin-top:10px;border:1px solid var(--gcc-line);background:var(--gcc-panel);color:var(--gcc-text);border-radius:9px;padding:8px 11px;font-size:11px;cursor:pointer}
      .gcc-heading{display:flex;align-items:center;gap:11px}

      /* Module views (Gmail & siblings): full-width, left-aligned, classy split panes */
      .gcc-top{width:min(1240px,100%);margin:0 auto 14px}
      .gcc-heading h1{margin:0;font-family:var(--serif,Georgia,serif);font-size:23px;font-weight:600;letter-spacing:.005em;color:var(--gcc-text)}
      .gcc-heading p{margin:1px 0 0;font-size:12px;color:var(--gcc-muted)}
      .gcc-mark{width:42px;height:42px;display:grid;place-items:center;border-radius:50%;border:1px solid color-mix(in srgb,var(--gcc-accent) 30%,var(--gcc-line));background:var(--gcc-accent-soft);color:var(--gcc-accent-strong);flex:none}
      .gcc-layout{width:min(1240px,100%);margin:0 auto}
      .gcc-panel{flex:1;width:100%;border-radius:18px;box-shadow:var(--shadow,0 10px 32px rgba(84,66,38,.06))}
      .gcc-panel-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:16px 20px}
      .gcc-panel-head h2{margin:0;font-family:var(--serif,Georgia,serif);font-size:20px;font-weight:600}
      .gcc-panel-head p{margin:2px 0 0;font-size:12px}
      .gcc-tools{display:flex;align-items:center;gap:8px;flex:1;justify-content:flex-end;min-width:min(340px,100%)}
      .gcc-search{display:flex;align-items:center;gap:8px;flex:0 1 400px;min-width:180px;border:1px solid var(--gcc-line);border-radius:11px;padding:0 12px;background:var(--paper,var(--gcc-panel));color:var(--gcc-muted)}
      .gcc-search:focus-within{border-color:var(--gcc-accent)}
      .gcc-search input{border:0!important;background:transparent!important;padding:10px 0!important;font-size:13px}
      .gcc-content{grid-template-columns:minmax(320px,5fr) minmax(0,7fr)}
      .gcc-list{padding:6px 8px;text-align:left}
      .gcc-item{display:flex;align-items:flex-start;gap:10px;width:100%;text-align:left;border:0;background:transparent;color:var(--gcc-text);font:inherit;cursor:pointer;padding:12px 10px;border-bottom:1px solid color-mix(in srgb,var(--gcc-line) 55%,transparent);border-radius:10px}
      .gcc-item>svg{flex:none;margin-top:2px;color:var(--gcc-muted)}
      .gcc-item-main{flex:1;min-width:0;text-align:left}
      .gcc-item b{display:block;font-size:13px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}
      .gcc-item small{display:-webkit-box;font-size:12px;text-align:left}
      .gcc-subject{color:var(--gcc-text);font-weight:600}
      .gcc-mail-date{margin-left:auto;padding-top:3px;text-align:right}
      .gcc-pill{flex:none;font-size:9.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:var(--gcc-accent-soft);color:var(--gcc-accent-strong)}
      .gcc-loading,.gcc-empty{display:flex;align-items:center;justify-content:center;gap:9px;padding:52px 18px;text-align:center;font-size:12.5px}
      .gcc-detail{text-align:left}
      .gcc-detail h3{font-family:var(--serif,Georgia,serif);font-size:19px;font-weight:600;margin:0 0 6px}
      .gcc-detail-meta{font-size:12px;margin-bottom:10px}
      .gcc-mail-meta p{margin:3px 0;font-size:12.5px}
      .gcc-error,.gcc-notice{flex:none;padding:10px 20px;font-size:12.5px;border-bottom:1px solid var(--gcc-line)}
      .gcc-form{display:grid;gap:12px;margin-top:14px;text-align:left}
      .gcc-form label{display:grid;gap:6px;font-size:12px;font-weight:600;color:var(--gcc-muted)}
      .gcc-form textarea{min-height:110px;resize:vertical;font:inherit}
      .gcc-form input,.gcc-form textarea,.gcc-form select{font:inherit;font-size:13px}
    `}</style>
    {!showAppPicker && <header className="gcc-top">
      <div className="gcc-heading"><div className="gcc-mark"><current.icon size={20}/></div><div><h1>Google Connect</h1><p>{current.label + " · Google account"}</p></div></div>
      <button className="gcc-back-apps" onClick={() => { setShowAppPicker(true); setSelected(null); setDetail(null); setShowComposer(false); window.history.replaceState(null,"","/workspace"); }}>← All Google apps</button>
    </header>}
    {showAppPicker ? <div className="gcc-picker-wrap"><div className="gcc-picker">
      <div className="gcc-picker-eyebrow">Connected Workspace</div>
      <h1>Google <em>Connect</em></h1>
      <p className="gcc-picker-sub">Your Google apps, together in one place. Choose one to open it inside PRYSM.</p>
      {connection && (connection.connected
        ? <div className="gcc-picker-status"><i/><span><b>{connection.services.length} of {modules.length} services connected</b>{connection.email ? " · " + connection.email : ""}</span></div>
        : <div className="gcc-picker-status off"><i/><span>Google account not connected yet · <a href="/settings" style={{ textDecoration: "underline" }}>Connect in Settings</a></span></div>)}
      <div className="gcc-app-picker" aria-label="Google apps">
        {modules.map((m, index) => {
          const isConnected = connection?.services.includes(m.id);
          return <button key={m.id} className="gcc-app-card" style={{ animationDelay: `${0.06 * index + 0.08}s` }} onClick={() => { setActive(m.id); setQuery(""); setShowComposer(false); setShowAppPicker(false); window.history.replaceState(null,"","/workspace?module="+m.id); void load(m.id,""); }}>
            <span className="gcc-app-open"><ArrowUpRight size={15}/></span>
            <span className="gcc-app-icon"><m.icon size={23} strokeWidth={1.7}/></span>
            <strong>{m.label}</strong><small>{m.subtitle}</small>
            {connection && <span className={"gcc-app-state" + (isConnected ? "" : " off")}><i/>{isConnected ? "Connected" : "Not connected"}</span>}
          </button>;
        })}
      </div>
    </div></div> : <div className="gcc-layout">
      <section className="gcc-panel">
        <div className="gcc-panel-head">
          <div><h2>{current.label}</h2><p>{current.subtitle}</p></div>
          <div className="gcc-tools">
            <div className="gcc-search"><Search size={14}/><input aria-label={"Search " + current.label} style={inputStyle} placeholder="Search…" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void load(active, query); }}/></div>
            <button style={buttonStyle} aria-label="Refresh" onClick={() => void load(active)}><RefreshCw size={14}/></button>
            {canCreate && <button style={{ ...buttonStyle, background: "var(--accent-soft)", color: "var(--accent-strong)", borderColor: "var(--accent)" }} onClick={() => { setSelected(null); setDetail(null); setEditingId(null); setForm({ title: "", to: "", subject: "", message: "", start: "", end: "", location: "", due: "" }); setShowComposer(true); }}><Plus size={14}/><span>{active === "gmail" ? "Compose" : "New"}</span></button>}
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
                  <span className="gcc-item-main"><b style={{ textDecoration: isDone ? "line-through" : "none" }}>{active === "gmail" ? (String(item.from || "Unknown sender").replace(/<[^>]+>/, "").replace(/"/g, "").trim() || "Unknown sender") : title}</b><small>{active === "gmail" ? <><span className="gcc-subject">{title}</span>{subtitle ? " · " + subtitle : ""}</> : subtitle}</small></span>{active === "gmail" && <span className="gcc-mail-date">{item.internalDate ? new Date(Number(item.internalDate)).toLocaleDateString("en-IN",{day:"numeric",month:"short"}) : ""}</span>}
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
                <div style={{ display: "flex", gap: 8 }}><button style={{ ...buttonStyle, background: "var(--accent-soft)", color: "var(--accent-strong)", borderColor: "var(--accent)" }} disabled={loading} onClick={() => void submit()}><Send size={13}/>{active === "gmail" ? "Send" : "Save"}</button><button style={buttonStyle} onClick={() => setShowComposer(false)}><X size={13}/> Cancel</button></div>
              </div>
            </> : detail ? <><h3>{detail.subject ?? detail.summary ?? detail.name ?? detail.title ?? titleOf(detail)}</h3><div className="gcc-detail-meta">{detail.from ?? detail.date ?? dateLabel(detail.start?.dateTime ?? detail.modifiedTime)}</div>
                {active === "gmail" ? <><div className="gcc-mail-meta"><p><b>From:</b> {detail.from}</p><p><b>To:</b> {detail.to}</p></div><div className="gcc-message-body">{detail.body}</div><div className="gcc-form"><label>Reply<textarea style={inputStyle} value={form.message} onChange={e => setForm(v => ({ ...v, message: e.target.value }))}/></label><button style={buttonStyle} disabled={loading || !form.message.trim()} onClick={() => void reply()}><Send size={13}/> Reply</button></div></> : active === "calendar" ? <><p>{detail.location ?? "No location"}</p><p>{dateLabel(detail.start?.dateTime ?? detail.start?.date)} – {dateLabel(detail.end?.dateTime ?? detail.end?.date)}</p><button style={buttonStyle} onClick={() => { const local = (v?: string) => v ? new Date(v).toISOString().slice(0,16) : ""; setEditingId(detail.id); setAllDay(Boolean(detail.start?.date && !detail.start?.dateTime)); setForm(v => ({ ...v, title: detail.summary ?? "", location: detail.location ?? "", start: detail.start?.date ?? local(detail.start?.dateTime), end: detail.end?.date ?? local(detail.end?.dateTime) })); setShowComposer(true); }}>Edit event</button></> : active === "docs" ? <><p>{detail.body || "This document is empty."}</p><a href={"https://docs.google.com/document/d/" + detail.documentId + "/edit"} target="_blank" rel="noreferrer" style={{ textDecoration: "underline", fontSize: 12 }}>Open in Google Docs <ExternalLink size={12}/></a></> : active === "sheets" ? <><p>{detail.properties?.title}</p>{detail.sheets?.[0]?.data?.[0]?.rowData && <div style={{ overflow: "auto", maxHeight: 360, margin: "12px 0" }}><table style={{ borderCollapse: "collapse", fontSize: 11, width: "100%" }}><tbody>{detail.sheets[0].data[0].rowData.map((row: Item, ri: number) => <tr key={ri}>{(row.values ?? []).map((cell: Item, ci: number) => <td key={ci} style={{ border: "1px solid var(--line)", padding: "6px 8px", minWidth: 70, textAlign: "left" }}>{cell.formattedValue ?? ""}</td>)}</tr>)}</tbody></table></div>}<a href={"https://docs.google.com/spreadsheets/d/" + detail.spreadsheetId + "/edit"} target="_blank" rel="noreferrer" style={{ textDecoration: "underline", fontSize: 12 }}>Open spreadsheet <ExternalLink size={12}/></a></> : active === "drive" ? <><p>{detail.description || detail.mimeType}</p><p style={muted}>Modified {dateLabel(detail.modifiedTime)}</p>{detail.preview?.contentBase64 && detail.preview.mimeType?.startsWith("image/") && <Image alt={detail.name} src={"data:" + detail.preview.mimeType + ";base64," + detail.preview.contentBase64} width={640} height={360} unoptimized style={{ width: "100%", height: "auto", maxHeight: 360, objectFit: "contain", borderRadius: 10, margin: "10px 0" }}/>}{detail.preview?.contentBase64 && detail.preview.mimeType?.startsWith("application/pdf") && <iframe title="File preview" src={"data:application/pdf;base64," + detail.preview.contentBase64} style={{ width: "100%", height: 420, border: 0, borderRadius: 8 }}/>}{detail.preview?.contentBase64 && detail.preview.mimeType?.startsWith("text/") && <pre style={{ whiteSpace: "pre-wrap", fontSize: 11, maxHeight: 300, overflow: "auto" }}>{decodeBody(detail.preview.contentBase64)}</pre>}{detail.webViewLink && <a href={detail.webViewLink} target="_blank" rel="noreferrer" style={{ textDecoration: "underline", fontSize: 12 }}>Open in Google Drive <ExternalLink size={12}/></a>}</> : <p>{detail.location ?? detail.description ?? detail.notes ?? " "}</p>}</>
              : selected ? <><h3>{titleOf(selected)}</h3><div className="gcc-detail-meta">{subtitleOf(selected)}</div><p>{selected.description ?? selected.location ?? selected.notes ?? selected.snippet ?? "Select an item to see its details."}</p>{active === "calendar" && <>{selected.htmlLink && <a href={selected.htmlLink} target="_blank" rel="noreferrer" style={{ textDecoration: "underline", fontSize: 12 }}>Open in Calendar <ExternalLink size={12}/></a>}<div style={{ marginTop: 16 }}><button style={buttonStyle} onClick={() => { const local = (v?: string) => v ? new Date(v).toISOString().slice(0,16) : ""; setEditingId(selected.id); setAllDay(Boolean(selected.start?.date && !selected.start?.dateTime)); setForm(v => ({ ...v, title: selected.summary ?? "", location: selected.location ?? "", start: selected.start?.date ?? local(selected.start?.dateTime), end: selected.end?.date ?? local(selected.end?.dateTime) })); setShowComposer(true); }}>Edit event</button></div></>}</>
              : <div className="gcc-empty" style={{ paddingTop: 70 }}>Select an item to view details{canCreate ? ", or create something new." : "."}</div>}
          </div>
        </div>
      </section>
    </div>}
  </main>;
}
