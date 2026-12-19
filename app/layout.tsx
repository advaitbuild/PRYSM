import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import PWARegister from "./pwa-register";
import ThemeManager from "@/components/ThemeManager";
import RouteSidebar from "@/components/route-sidebar";

export const metadata: Metadata = {
  title: "PRYSM — Personal Command Centre",
  description: "One clear view of your work, priorities, and day.",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Request headers are required for Next.js to apply per-request CSP nonces.
  await headers();

  return (
    <html lang="en">
      <body>
        <ThemeManager />
        <PWARegister />
        <RouteSidebar />
        {children}
      </body>
    </html>
  );
}
