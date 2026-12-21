"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Home, CalendarDays, Settings2, Menu } from "lucide-react";
import BrandMark from "@/components/brand-mark";

const links = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/workspace", label: "Google Connect", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

// Same dock, brand and mobile behaviour as the main workspace sidebar.
export default function RouteSidebar() {
  const pathname = usePathname();
  const [suppressed, setSuppressed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  if (pathname === "/" || pathname.startsWith("/login") || pathname.startsWith("/auth") || pathname.startsWith("/complete-profile") || pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password") || pathname.startsWith("/offline") || pathname.startsWith("/privacy")) return null;
  return (
    <>
      <button className="mobile-trigger route-mobile-trigger" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={19} /></button>
      {mobileOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar sidebar-dock ${mobileOpen ? "sidebar-open" : ""} ${suppressed ? "sidebar-suppressed" : ""}`} aria-label="Main navigation" onMouseLeave={() => setSuppressed(false)}>
        <div className="brand" aria-label="PRYSM"><BrandMark /><span className="brand-wordmark">PRYSM</span></div>
        <nav>{links.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return <Link key={label} href={href} className={`nav-link ${active ? "selected" : ""}`} aria-label={label} title={label} onClick={(e) => { setSuppressed(true); setMobileOpen(false); e.currentTarget.blur(); }}>
            <Icon size={17} /><span>{label}</span>
          </Link>;
        })}</nav>
      </aside>
    </>
  );
}
