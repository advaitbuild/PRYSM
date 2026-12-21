import Link from "next/link";
export default function OfflinePage() {
  return (
    <main className="offline-page">
      <div>
        <h1>You&apos;re offline.</h1>
        <p>PRYSM&apos;s cached workspace shell is available. Reconnect for live data and integrations.</p>
        <Link href="/">Return to PRYSM</Link>
      </div>
    </main>
  );
}
