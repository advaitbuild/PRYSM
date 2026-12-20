"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ListTodo, FolderKanban, CalendarDays, Bell, Target, NotebookPen, Wallet, TrendingUp, FileLock2, Droplets, Timer, Settings2 } from "lucide-react";

const links = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/?view=Tasks", label: "Tasks", icon: ListTodo },
  { href: "/?view=Projects", label: "Projects", icon: FolderKanban },
  { href: "/?view=Calendar", label: "Calendar", icon: CalendarDays },
  { href: "/?view=Reminders", label: "Reminders", icon: Bell },
  { href: "/?view=Goals%20%26%20Habits", label: "Goals & Habits", icon: Target },
  { href: "/?view=Notes", label: "Notes", icon: NotebookPen },
  { href: "/?view=Finance", label: "Finance", icon: Wallet },
  { href: "/?view=Financial%20Planning", label: "Financial Planning", icon: TrendingUp },
  { href: "/?view=Document%20Vault", label: "Document Vault", icon: FileLock2 },
  { href: "/?view=Water", label: "Water", icon: Droplets },
  { href: "/?view=Focus", label: "Focus", icon: Timer },
  { href: "/workspace", label: "Google Connect", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

export default function RouteSidebar() {
  const pathname = usePathname();
  if (pathname === "/" || pathname.startsWith("/login") || pathname.startsWith("/auth") || pathname.startsWith("/complete-profile") || pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password") || pathname.startsWith("/offline") || pathname.startsWith("/privacy")) return null;
  return (
    <aside className="sidebar sidebar-dock" aria-label="Main navigation">
      <nav>{links.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : href.startsWith("/workspace") ? pathname.startsWith("/workspace") : href.startsWith("/settings") ? pathname.startsWith("/settings") : false;
        return <Link key={label} href={href} className={`nav-link ${active ? "selected" : ""}`} aria-label={label} title={label}>
          <Icon size={17}/><span>{label}</span>
        </Link>;
      })}</nav>
    </aside>
  );
}
