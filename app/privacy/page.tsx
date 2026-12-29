import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy — PRYSM",
  description: "How PRYSM handles personal information and Google user data.",
  robots: { index: true, follow: true },
};

const sections: LegalSection[] = [
  { title: "1. What PRYSM handles", body: [
    "Account details (name, email, authentication) to create and secure your account. Workspace data you enter — tasks, projects, notes, expenses, goals, habits, settings — to run the app and sync it across your devices.",
    "Payment method labels you save (such as bank or UPI nickname and last 4 digits) stay private to your account. PRYSM never asks for full card numbers, PINs, or banking passwords.",
  ]},
  { title: "2. Google data", body: [
    "Google services are optional and connect only when you choose. Depending on what you grant, PRYSM can access Calendar (list, create, update events), Gmail (list, search, read, send, reply), Drive (browse and preview, read-only), Tasks, Sheets and Docs (view), and Contacts (search, read-only). PRYSM never asks for your Google password, and Google sign-in does not by itself connect these services.",
    "Google content is fetched on demand when you open a module or act. PRYSM does not sell Google data, use it for advertising or ad profiles, or use it to train general-purpose AI models. Use and transfer comply with the Google API Services User Data Policy, including Limited Use.",
    "Disconnect any time in Settings, or remove access in your Google Account security settings. Disconnecting revokes the stored token and removes the connection from PRYSM; it does not delete anything in your Google account.",
  ]},
  { title: "3. Chat", body: [
    "Chat is private by design: people find you only by exact email or phone (findable is on until you turn it off), your email and number are never shown, and there is no online status, last-seen, exploring, or suggestions. Read receipts and quiet hours are yours to control.",
    "Honestly: chat is not end-to-end encrypted yet. Messages are protected by database-level access rules so only chat members can read them through the app, but PRYSM's servers could technically access them. Deleted messages are removed from the app and purged from the database.",
  ]},
  { title: "4. Storage, backup, security", body: [
    "Data is stored with Supabase under per-account access controls; the app is hosted on Vercel. Google OAuth tokens are encrypted on the server (AES-256-GCM) and never exposed to the browser.",
    "PRYSM keeps daily automatic restore points (last 30) and lets you download a JSON backup or restore from one. Restoring replaces workspace data and merges payment methods. Private vault files are not in downloaded backups. No service can guarantee absolute security, but reasonable measures protect against unauthorised access, loss, or misuse.",
  ]},
  { title: "5. Cookies and local storage", body: [
    "PRYSM uses cookies and browser local storage only to keep you signed in, remember your theme and settings, and paint your workspace quickly from a private on-device cache. No advertising or cross-site tracking cookies.",
  ]},
  { title: "6. Sharing", body: [
    "PRYSM does not sell personal information. Data is processed by infrastructure providers (Supabase, Vercel, Google) only as needed to run the service, or disclosed where law requires.",
  ]},
  { title: "7. Your choices and deletion", body: [
    "Export your data any time with Download backup in Settings. Delete your account in Settings to remove your account and associated data, except limited retention required for security or law. Copies you exported yourself are yours to keep or delete.",
    "PRYSM is not designed for children under 13 and does not knowingly collect their information.",
  ]},
  { title: "8. Changes and contact", body: [
    "This policy may change as PRYSM evolves; the latest version and date live on this page. For privacy questions, use the support contact on the PRYSM Google consent screen, or the controls in Settings.",
  ]},
];

export default function PrivacyPolicyPage() {
  return <LegalPage title="Privacy Policy" intro="What PRYSM handles, why, and the choices you have. Short version: your data runs your workspace — nothing is sold, advertised with, or used to train AI models." sections={sections} otherHref="/terms" otherLabel="Terms & Conditions" />;
}
