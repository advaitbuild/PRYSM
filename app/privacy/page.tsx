import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — PRYSM",
  description: "How PRYSM collects, uses, stores, and protects personal information and Google user data.",
  robots: { index: true, follow: true },
};

const sections = [
  {
    title: "1. Information PRYSM handles",
    body: [
      "Account information, such as your name, email address, and authentication details, is used to create and secure your PRYSM account.",
      "Workspace information you enter in PRYSM—such as tasks, projects, notes, expenses, goals, and settings—is stored to provide the command-centre features and keep your workspace available across sessions.",
      "If you choose to connect a Google service, PRYSM receives the OAuth credentials and permissions needed for the specific service you selected. Depending on the permission you grant, this can include access to Google Calendar events, Gmail messages and sending, Google Drive file metadata and read-only file content, Google Tasks, Google Sheets, Google Docs, and read-only Google Contacts.",
      "PRYSM does not ask for your Google password. Google sign-in and Google service connections are separate: linking Google as a sign-in method does not automatically connect the Google services listed above.",
    ],
  },
  {
    title: "2. How Google user data is used",
    body: [
      "Google permissions are requested only after you choose to connect the relevant service. PRYSM uses Calendar access to list, create, and update events; Gmail access to list, search, read, compose, and reply to messages; Drive access to browse, search, and preview files; Tasks access to list, create, and complete tasks; Sheets and Docs access to browse and display document content; and Contacts access to search and display contact details.",
      "Google Workspace content is fetched on demand when you open a module or perform an action. PRYSM does not continuously synchronise your Google content in the background. Calendar events and Google Tasks can be created or updated through the actions shown in PRYSM; Gmail messages can be sent or replied to; Drive and Contacts access is read-only. Sheets and Docs content is displayed for viewing, and can be opened in the corresponding Google app for further editing.",
      "PRYSM does not use Google user data for advertising, sell it, or use it to build advertising profiles. Google user data is not used to train or improve general-purpose AI or machine-learning models.",
      "PRYSM does not transfer Google user data to third parties for their own purposes. Data may be processed by infrastructure providers only as needed to operate, secure, and store PRYSM, or where disclosure is required by law.",
      "PRYSM\u2019s use and transfer of information received from Google APIs will comply with the Google API Services User Data Policy, including its Limited Use requirements. Google user data is used only to provide or improve user-facing features that are visible and requested by you, to maintain and improve security, to comply with applicable law, or for the other limited purposes expressly permitted by that policy.",
    ],
  },
  {
    title: "3. Storage and security",
    body: [
      "PRYSM uses Supabase for account and workspace data storage, with access controls intended to restrict records to the authenticated account that owns them.",
      "Google OAuth tokens are encrypted on the server using authenticated AES-256-GCM encryption before they are stored. Encryption keys are held in server-side environment configuration and are not exposed to the browser.",
      "PRYSM uses Vercel to host and deliver the application. No internet service can guarantee absolute security, but reasonable technical and organisational measures are used to protect information against unauthorised access, loss, or misuse.",
    ],
  },
  {
    title: "4. Sharing and service providers",
    body: [
      "PRYSM does not sell personal information or Google user data. Information is shared only when needed to provide the service, protect users and the application, comply with law, or respond to a valid legal request.",
      "Infrastructure providers, including Supabase and Vercel, may process information on PRYSM's behalf under their applicable security and privacy terms. Google processes information when you use Google services, subject to Google's own privacy policy and terms.",
    ],
  },
  {
    title: "5. Your choices, disconnection, and deletion",
    body: [
      "You can choose whether to connect each Google service. You can disconnect Google services from PRYSM Settings. The current control disconnects all connected Google services together. Disconnection asks Google to revoke the stored token and removes the stored connection from PRYSM; it does not delete information already held in your Google account.",
      "You can remove PRYSM's access from your Google Account security settings at any time. You can also use the account-deletion controls in PRYSM Settings to request deletion of your PRYSM account and associated application data.",
      "If you revoke access directly through Google, PRYSM may no longer be able to use that connection. Any separate copies or exports you created outside PRYSM are not automatically deleted.",
    ],
  },
  {
    title: "6. Data retention",
    body: [
      "PRYSM retains account and workspace information while your account remains active or as needed to provide the service. Google connection credentials are retained while the relevant service remains connected.",
      "When you disconnect a Google service, its stored connection is removed. When you delete your PRYSM account, associated data is deleted or scheduled for deletion, except where limited retention is required for security, dispute resolution, legal compliance, or legitimate backup-cycle operations.",
    ],
  },
  {
    title: "7. Children's privacy",
    body: [
      "PRYSM is not designed for children under 13, and PRYSM does not knowingly collect personal information from children under 13.",
    ],
  },
  {
    title: "8. Changes to this policy",
    body: [
      "This policy may be updated when PRYSM's features, data practices, or legal requirements change. The latest version and its effective date will be published on this page.",
    ],
  },
  {
    title: "9. Contact",
    body: [
      "For privacy questions or requests, use the support contact shown on the PRYSM Google consent screen. For account and connected-service controls, open Settings inside PRYSM.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#090b12] px-5 py-12 text-slate-200 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/login" className="inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white">
          <span aria-hidden="true">←</span> Back to PRYSM
        </Link>

        <header className="mt-12 border-b border-white/10 pb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-violet-300">PRYSM · Legal</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">Privacy Policy</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-400">
            This policy explains what information PRYSM handles, why it is used, and the choices available to you.
          </p>
          <p className="mt-5 text-sm text-slate-500">Effective date: 19 December 2026</p>
        </header>

        <section className="mt-8 rounded-2xl border border-violet-300/15 bg-violet-300/[0.06] p-5 sm:p-6">
          <h2 className="text-base font-semibold text-white">Your Google data stays under your control</h2>
          <p className="mt-2 text-sm leading-6 text-slate-300">
            Google services are optional. PRYSM requests access only after you choose to connect, protects stored OAuth tokens with server-side encryption, and provides a way to disconnect connected services in Settings. Drive access includes read-only access to file metadata and content so files can be browsed and previewed.
          </p>
        </section>

        <div className="mt-10 space-y-9">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-lg font-semibold text-white">{section.title}</h2>
              <div className="mt-3 space-y-3">
                {section.body.map((paragraph) => (
                  <p key={paragraph} className="text-sm leading-7 text-slate-400">{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <footer className="mt-14 border-t border-white/10 pt-6 text-xs leading-6 text-slate-500">
          <p>© 2026 PRYSM. This page is provided for transparency about PRYSM&apos;s privacy practices.</p>
          <Link href="/login" className="mt-2 inline-block text-slate-300 underline decoration-white/20 underline-offset-4 hover:text-white">Return to PRYSM</Link>
        </footer>
      </div>
    </main>
  );
}
