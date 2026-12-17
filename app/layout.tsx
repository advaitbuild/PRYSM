import type { Metadata } from "next";
import "./globals.css";
import PWARegister from "./pwa-register";
export const metadata: Metadata = {
  title: "PRYSM — Personal Command Centre",
  description: "One clear view of your work, priorities, and day.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><PWARegister />{children}</body></html>;
}