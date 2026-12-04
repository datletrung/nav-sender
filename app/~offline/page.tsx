import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-stone-50 via-emerald-50 to-stone-50 p-8 text-center">
      <div className="mb-6 grid h-16 w-16 place-items-center rounded-2xl border border-emerald-100 bg-white text-3xl text-emerald-800 shadow-lg" aria-hidden="true">⌁</div>
      <div className="text-xs font-bold tracking-widest text-emerald-800">NO SIGNAL</div>
      <h1 className="mb-2 mt-3 text-3xl font-bold tracking-tight text-slate-800 sm:text-4xl">You’re off the map.</h1>
      <p className="max-w-sm text-sm leading-relaxed text-slate-500">
        Nav Sender needs a connection to search places and send a destination.
        Get back online and try again.
      </p>
      <Link className="mt-6 inline-flex items-center gap-3 rounded-lg bg-emerald-800 px-4 py-3 text-sm font-bold text-white" href="/">Try again <span aria-hidden="true">→</span></Link>
    </main>
  );
}
