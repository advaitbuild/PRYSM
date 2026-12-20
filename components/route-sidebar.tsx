"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, CalendarDays, Settings2 } from "lucide-react";

const links = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/workspace?module=calendar", label: "Google Workspace", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

export default function RouteSidebar() {
  const pathname = usePathname();
  if (pathname === "/" || pathname.startsWith("/login") || pathname.startsWith("/auth") || pathname.startsWith("/complete-profile") || pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password") || pathname.startsWith("/offline") || pathname.startsWith("/privacy")) return null;
  return (
    <aside className="sidebar sidebar-dock route-sidebar" aria-label="Main navigation">
      <nav>{links.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : href.startsWith("/workspace") ? pathname.startsWith("/workspace") : pathname.startsWith("/settings");
        return <Link key={label} href={href} className={`nav-link ${active ? "selected" : ""}`} aria-label={label} title={label}>
          <Icon size={17}/><span>{label}</span>
        </Link>;
      })}</nav>
    </aside>
  );
}
