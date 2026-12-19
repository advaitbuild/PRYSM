"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, CalendarDays, Mail, HardDrive, ListTodo, Settings2 } from "lucide-react";

const links = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/workspace?module=calendar", label: "Google Workspace", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

export default function RouteSidebar() {
  const pathname = usePathname();
  if (pathname === "/" || pathname.startsWith("/login") || pathname.startsWith("/auth") || pathname.startsWith("/complete-profile") || pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password") || pathname.startsWith("/offline") || pathname.startsWith("/privacy")) return null;
  return <>
    <aside className="route-sidebar" aria-label="PRYSM navigation">
      <Link href="/" className="route-sidebar-brand">PRYSM</Link>
      <nav>
        {links.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : href.startsWith("/workspace") ? pathname.startsWith("/workspace") : pathname.startsWith("/settings");
          return <Link key={label} href={href} className={active ? "active" : ""} aria-label={label} title={label}>
            <Icon size={17}/><span>{label}</span>
          </Link>;
        })}
      </nav>
    </aside>
    <style jsx global>{`
      .route-sidebar{position:fixed;z-index:80;left:12px;top:50%;transform:translateY(-50%);width:48px;padding:9px 6px;border:1px solid var(--line,rgba(120,130,150,.2));border-radius:18px;background:var(--panel,rgba(24,27,34,.94));box-shadow:0 12px 36px rgba(0,0,0,.12);display:flex;flex-direction:column;gap:10px;transition:width .22s ease,padding .22s ease;overflow:hidden}
      .route-sidebar:hover,.route-sidebar:focus-within{width:190px;padding:12px}
      .route-sidebar-brand{height:25px;display:flex;align-items:center;justify-content:center;color:var(--text);font-size:11px;font-weight:750;letter-spacing:2px;text-decoration:none;white-space:nowrap}
      .route-sidebar nav{display:grid;gap:5px}
      .route-sidebar nav a{height:39px;display:flex;align-items:center;gap:12px;padding:0 9px;border-radius:11px;color:var(--muted,var(--text));text-decoration:none;white-space:nowrap;font-size:12px;opacity:.8}
      .route-sidebar nav a span{opacity:0;transition:opacity .15s ease}
      .route-sidebar:hover nav a span,.route-sidebar:focus-within nav a span{opacity:1}
      .route-sidebar nav a.active{background:var(--surface,rgba(130,150,255,.13));color:var(--text);opacity:1}
      @media(max-width:760px){.route-sidebar{left:8px;top:auto;bottom:12px;transform:none;width:auto;max-width:calc(100vw - 16px);padding:7px 9px;border-radius:16px}.route-sidebar-brand{display:none}.route-sidebar nav{display:flex}.route-sidebar nav a{width:42px;height:42px;justify-content:center;padding:0}.route-sidebar nav a span{display:none!important}.route-sidebar:hover,.route-sidebar:focus-within{width:auto;padding:7px 9px}}
    `}</style>
  </>;
}
