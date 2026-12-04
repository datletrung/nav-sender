import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="offline-page">
      <div className="offline-mark" aria-hidden="true">⌁</div>
      <div className="eyebrow">NO SIGNAL</div>
      <h1>You’re off the map.</h1>
      <p>
        Nav Sender needs a connection to search places and send a destination.
        Get back online and try again.
      </p>
      <Link href="/">Try again <span aria-hidden="true">→</span></Link>
    </main>
  );
}
