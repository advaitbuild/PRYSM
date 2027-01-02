import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource-variable/inter";
import "@fontsource/cormorant-garamond/500-italic.css";
import "@fontsource/cormorant-garamond/600-italic.css";
import "./globals.css";
import PWARegister from "./pwa-register";
import ThemeManager from "@/components/ThemeManager";
import RouteSidebar from "@/components/route-sidebar";
import Spotlight from "@/components/spotlight";
import KeyboardInset from "@/components/keyboard-inset";
import ZoomCompensation from "@/components/zoom-compensation";
import PremiumSystem from "@/components/premium-system";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f2e9" },
    { media: "(prefers-color-scheme: dark)", color: "#211d26" },
  ],
};

export const metadata: Metadata = {
  title: "PRYSM — Personal Command Centre",
  description: "One clear view of your work, priorities, and day.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "PRYSM", statusBarStyle: "default" },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Request headers are required for Next.js to apply per-request CSP nonces.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Apply the saved theme before first paint so there is no theme flash.
  // Mirrors readTheme()/applyTheme() in lib/theme.ts; colours are unchanged.
  const themeScript = "(function(){try{var r=document.documentElement;"
    + "var v=localStorage.getItem('prysm-theme-variant');r.dataset.variant=['ivory','sage','dawn','mist','rose','ocean'].indexOf(v)>-1?v:'ivory';"
    + "r.dataset.theme=localStorage.getItem('prysm-theme')==='dark'?'dark':'light';"
    + "r.dataset.sidebar=localStorage.getItem('prysm-sidebar-mode')==='labels'?'labels':'icons';"
    + "}catch(e){}})();";

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} />
        <ThemeManager />
        <Spotlight />
        <KeyboardInset />
        <ZoomCompensation />
        <PremiumSystem />
        <PWARegister />
        <RouteSidebar />
        {children}
      </body>
    </html>
  );
}
