"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Home, ListTodo, MessageCircle, Music2, FolderKanban, CalendarDays,
  Bell, Target, NotebookPen, Wallet, TrendingUp, FileLock2, Droplets,
  Timer, Settings2, Menu,
} from "lucide-react";

// The same sidebar as the main workspace — same items, same order, same
// dock — on the route pages (Settings, Google Connect). Section links go
// back to the workspace at that view; Settings is selected on /settings.
const links = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/?view=Tasks", label: "Tasks", icon: ListTodo },
  { href: "/?view=Chat", label: "Chat", icon: MessageCircle },
  { href: "/?view=Music", label: "Music", icon: Music2 },
  { href: "/?view=Projects", label: "Projects", icon: FolderKanban },
  { href: "/?view=Calendar", label: "Calendar", icon: CalendarDays },
  { href: "/workspace", label: "Google Connect", icon: CalendarDays },
  { href: "/?view=Reminders", label: "Reminders", icon: Bell },
  { href: "/?view=Goals%20%26%20Habits", label: "Goals & Habits", icon: Target },
  { href: "/?view=Notes", label: "Notes", icon: NotebookPen },
  { href: "/?view=Finance", label: "Finance", icon: Wallet },
  { href: "/?view=Financial%20Planning", label: "Financial Planning", icon: TrendingUp },
  { href: "/?view=Document%20Vault", label: "Document Vault", icon: FileLock2 },
  { href: "/?view=Water", label: "Water", icon: Droplets },
  { href: "/?view=Focus", label: "Focus", icon: Timer },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

export default function RouteSidebar() {
  const pathname = usePathname();
  const [suppressed, setSuppressed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Phone: left-edge swipe opens the sidebar, swipe left closes it.
  useEffect(() => {
    let startX = 0, startY = 0, tracking = false;
    const onStart = (e: TouchEvent) => { const t = e.touches[0]; startX = t.clientX; startY = t.clientY; tracking = window.innerWidth <= 760 && (mobileOpen || startX <= 28); };
    const onEnd = (e: TouchEvent) => { if (!tracking) return; tracking = false; const t = e.changedTouches[0]; const dx = t.clientX - startX, dy = Math.abs(t.clientY - startY); if (dy > 70) return; if (!mobileOpen && dx > 56) setMobileOpen(true); else if (mobileOpen && dx < -56) setMobileOpen(false); };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    return () => { window.removeEventListener("touchstart", onStart); window.removeEventListener("touchend", onEnd); };
  }, [mobileOpen]);
  if (pathname === "/" || pathname.startsWith("/login") || pathname.startsWith("/auth") || pathname.startsWith("/complete-profile") || pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password") || pathname.startsWith("/offline") || pathname.startsWith("/privacy") || pathname.startsWith("/terms")) return null;
  return (
    <>
      <button className="mobile-trigger route-mobile-trigger" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={18} /></button>
      {mobileOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar sidebar-dock ${mobileOpen ? "sidebar-open" : ""} ${suppressed ? "sidebar-suppressed" : ""}`} aria-label="Main navigation" onMouseLeave={() => setSuppressed(false)}>
        <div className="brand" aria-label="PRYSM"><span className="brand-short" aria-hidden="true">P</span><span className="brand-wordmark">PRYSM</span></div>
        <nav>{links.map(({ href, label, icon: Icon }) => {
          const active = (href === "/settings" && pathname.startsWith("/settings"))
            || (href === "/workspace" && pathname.startsWith("/workspace"));
          return <Link key={label} href={href} className={`nav-link ${active ? "selected" : ""}`} aria-label={label} title={label} aria-current={active ? "page" : undefined} onClick={(e) => { setSuppressed(true); setMobileOpen(false); e.currentTarget.blur(); }}>
            <Icon size={16} /><span>{label}</span>
          </Link>;
        })}</nav>
      </aside>
    </>
  );
}
