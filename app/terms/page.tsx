import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms & Conditions — PRYSM",
  description: "The terms for using PRYSM, a personal command centre.",
  robots: { index: true, follow: true },
};

const sections: LegalSection[] = [
  { title: "1. The service", body: [
    "PRYSM is a personal command centre for your tasks, notes, calendar, money, music, and chat. It is a personal product, provided as-is and evolving; features may change, improve, or be removed over time. Seasonal editions and similar touches may arrive as updates for everyone.",
  ]},
  { title: "2. Your account", body: [
    "Keep your sign-in details to yourself and your account information accurate. You are responsible for activity under your account. Tell us through the support contact if you believe your account is compromised.",
  ]},
  { title: "3. Acceptable use", body: [
    "Use PRYSM lawfully and respectfully. Do not misuse the service, attempt to access other people's data, disrupt or overload the infrastructure, scrape or automate against it, or use Chat to harass, spam, or impersonate. Accounts that abuse the service may be limited or closed.",
  ]},
  { title: "4. Google services", body: [
    "Connecting Google services is optional and governed by Google's own terms and privacy policy as well as ours. You grant only the permissions you approve on Google's consent screen, and you can disconnect in Settings or revoke access in your Google Account at any time. If Google changes or withdraws an API, the related PRYSM feature may change or stop.",
  ]},
  { title: "5. Your data", body: [
    "Your workspace data is yours. PRYSM stores and processes it only to provide the service, as described in the Privacy Policy. You can export a backup or delete your account in Settings at any time.",
  ]},
  { title: "6. Availability", body: [
    "PRYSM aims to be available and reliable, with automatic restore points and backups, but no uptime is guaranteed. Maintenance, outages at providers, or your network may interrupt access. Keep a downloaded backup of anything critical.",
  ]},
  { title: "7. Liability", body: [
    "To the extent permitted by law, PRYSM is provided without warranties, and liability for indirect or consequential loss is excluded. Nothing here limits liability that cannot legally be limited. PRYSM is a personal organisation tool, not financial, medical, or legal advice.",
  ]},
  { title: "8. Changes and ending use", body: [
    "These terms may be updated as PRYSM evolves; the latest version and date live on this page, and continuing to use PRYSM means accepting them. You may stop using PRYSM and delete your account at any time. Sections that by nature should survive (data, liability) continue after deletion.",
  ]},
];

export default function TermsPage() {
  return <LegalPage title="Terms & Conditions" intro="The simple agreement for using PRYSM: your data is yours, use it fairly, and PRYSM is provided as-is as it keeps improving." sections={sections} otherHref="/privacy" otherLabel="Privacy Policy" />;
}
