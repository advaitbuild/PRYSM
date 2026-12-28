"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Mail, HardDrive, ListTodo, Sheet, FileText, Contact, CheckCircle2, CircleAlert, Unplug, ChevronDown, Layers3 } from "lucide-react";

const services = [
  { id: "calendar", name: "Google Calendar", detail: "Calendar events", icon: CalendarDays },
  { id: "gmail", name: "Gmail", detail: "Read and send email", icon: Mail },
  { id: "drive", name: "Google Drive", detail: "Browse and preview Drive files", icon: HardDrive },
  { id: "tasks", name: "Google Tasks", detail: "Tasks and lists", icon: ListTodo },
  { id: "sheets", name: "Google Sheets", detail: "Spreadsheets", icon: Sheet },
  { id: "docs", name: "Google Docs", detail: "Documents", icon: FileText },
  { id: "contacts", name: "Google Contacts", detail: "Read-only contacts", icon: Contact },
] as const;

type Status = { connected: boolean; email: string | null; services: string[] };

export default function GoogleIntegrations() {
  const [status, setStatus] = useState<Status>({ connected: false, email: null, services: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const connectedCount = services.filter(service => status.services.includes(service.id)).length;
  const allConnected = connectedCount === services.length;

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch("/api/google/status", { cache: "no-store", signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error("Google connection status could not be loaded.");
      setStatus(await response.json() as Status);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load Google connections.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  function connect(service: string) {
    window.location.assign("/api/google/connect?service=" + encodeURIComponent(service));
  }

  async function disconnect() {
    if (!window.confirm("Disconnect Google services from PRYSM and revoke the granted permissions?")) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/google/disconnect", { method: "POST", signal: AbortSignal.timeout(12000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Google could not be disconnected.");
      await refresh();
      setMessage("Google services disconnected.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Google could not be disconnected.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="settings-card google-workspace-card" style={{ marginTop: 14 }}>
    <div className="google-workspace-heading">
      <div className="google-workspace-mark"><Layers3 size={18}/></div>
      <div className="google-workspace-summary">
        <b>Google Workspace</b>
        <p>{loading ? "Checking your connection…" : status.connected ? status.email ? "Connected to " + status.email : "Google account connected" : "Connect your Google account to PRYSM."}</p>
      </div>
      <span className={"google-workspace-state " + (status.connected ? "is-connected" : "")}>
        {status.connected ? <CheckCircle2 size={14}/> : <CircleAlert size={14}/>}
        {loading ? "Checking" : allConnected ? "All linked" : connectedCount ? connectedCount + " of 7 linked" : "Not connected"}
      </span>
    </div>
    <div className="google-workspace-actions">
      <Link className="primary-button google-connect-all" href="/workspace" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>Open Command Centre ↗</Link>
      <button className="primary-button google-connect-all" type="button" disabled={loading || busy || allConnected} onClick={() => connect("all")}>
        {allConnected ? "All services connected" : connectedCount ? "Connect remaining services" : "Connect all services"}
      </button>
      <button className="google-manage-toggle" type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        Manage services <ChevronDown size={16} className={expanded ? "is-rotated" : ""}/>
      </button>
    </div>
    {expanded && <div className="google-service-list">
      {services.map(service => {
        const Icon = service.icon;
        const connected = status.services.includes(service.id);
        return <div className="google-service-row" key={service.id}>
          <div className="google-service-icon"><Icon size={16}/></div>
          <div className="google-service-copy"><b>{service.name}</b><small>{service.detail}</small></div>
          <span className={"google-service-status " + (connected ? "is-connected" : "")}>{connected ? "Connected" : "Not linked"}</span>
          <button className="outline-button google-service-action" type="button" disabled={loading || busy} onClick={() => connect(service.id)}>{connected ? "Add access" : "Connect"}</button>
        </div>;
      })}
    </div>}
    {status.connected && <div className="google-disconnect-row"><button className="outline-button" type="button" disabled={busy} onClick={() => void disconnect()}><Unplug size={14}/> {busy ? "Disconnecting…" : "Disconnect Google services"}</button></div>}
    {message && <p className="settings-message" role="status">{message}</p>}
    <p className="settings-help-copy">Google will show one consent screen for the selected permissions. You can change access or disconnect at any time.</p>
  </section>;
}
