"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Mail, HardDrive, ListTodo, Sheet, FileText, Contact, CheckCircle2, CircleAlert, Unplug } from "lucide-react";

const services = [
  { id: "calendar", name: "Google Calendar", detail: "Calendar event permission", icon: CalendarDays },
  { id: "gmail", name: "Gmail", detail: "Gmail read and send permissions", icon: Mail },
  { id: "drive", name: "Google Drive", detail: "Access to files selected or created by PRYSM", icon: HardDrive },
  { id: "tasks", name: "Google Tasks", detail: "Google Tasks permission", icon: ListTodo },
  { id: "sheets", name: "Google Sheets", detail: "Google Sheets permission", icon: Sheet },
  { id: "docs", name: "Google Docs", detail: "Google Docs permission", icon: FileText },
  { id: "contacts", name: "Google Contacts", detail: "Read-only contact permission", icon: Contact },
] as const;

type Status = { connected: boolean; email: string | null; services: string[] };

export default function GoogleIntegrations() {
  const [status, setStatus] = useState<Status>({ connected: false, email: null, services: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch("/api/google/status", { cache: "no-store" });
      if (!response.ok) throw new Error("Google connection status could not be loaded.");
      const data = await response.json() as Status;
      setStatus(data);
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
      const response = await fetch("/api/google/disconnect", { method: "POST" });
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

  return <section className="settings-card" style={{ marginTop: 14 }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
      <div><b>Google Workspace services</b><p>Connect services individually. PRYSM asks only for the permissions required by each service.</p></div>
      <span className="settings-status" style={{ color: status.connected ? "#287d4d" : "#86868b" }}>
        {status.connected ? <CheckCircle2 size={15}/> : <CircleAlert size={15}/>} {loading ? "Checking…" : status.connected ? "Account connected" : "Not connected"}
      </span>
    </div>
    {status.email && <p style={{ fontSize: 12, marginTop: 4 }}>Connected account: {status.email}</p>}
    <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
      {services.map(service => {
        const Icon = service.icon;
        const connected = status.services.includes(service.id);
        return <div key={service.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: "1px solid var(--border-subtle, rgba(128,128,128,.18))" }}>
          <div className="settings-icon"><Icon size={18}/></div>
          <div style={{ flex: 1, minWidth: 0 }}><b>{service.name}</b><p style={{ margin: "3px 0 0", fontSize: 12 }}>{service.detail}</p></div>
          <span className="settings-status" style={{ color: connected ? "#287d4d" : "#86868b", whiteSpace: "nowrap" }}>{connected ? "Connected" : "Not linked"}</span>
          <button className={connected ? "outline-button" : "primary-button"} type="button" disabled={loading || busy} onClick={() => connect(service.id)}>{connected ? "Add permissions" : "Connect"}</button>
        </div>;
      })}
    </div>
    {status.connected && <div style={{ marginTop: 14 }}><button className="outline-button" type="button" disabled={busy} onClick={() => void disconnect()}><Unplug size={14}/> {busy ? "Disconnecting…" : "Disconnect all Google services"}</button></div>}
    {message && <p className="settings-message" role="status">{message}</p>}
    <p className="settings-help-copy">Google may show additional verification notices for sensitive permissions. You can disconnect the integration at any time.</p>
  </section>;
}
