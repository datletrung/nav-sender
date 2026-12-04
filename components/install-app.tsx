"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function subscribeToDisplayMode(onChange: () => void) {
  const mediaQuery = window.matchMedia("(display-mode: standalone)");
  mediaQuery.addEventListener("change", onChange);
  window.addEventListener("appinstalled", onChange);

  return () => {
    mediaQuery.removeEventListener("change", onChange);
    window.removeEventListener("appinstalled", onChange);
  };
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator &&
      (navigator as Navigator & { standalone?: boolean }).standalone === true)
  );
}

function isIosDevice() {
  const platform = navigator.userAgent.toLowerCase();
  return (
    /iphone|ipad|ipod/.test(platform) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function subscribeToDevice() {
  return () => {};
}

export function InstallAppButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const isInstalled = useSyncExternalStore(
    subscribeToDisplayMode,
    isStandalone,
    () => false
  );
  const isIos = useSyncExternalStore(subscribeToDevice, isIosDevice, () => false);

  useEffect(() => {
    function handleInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    }

    function handleInstalled() {
      setInstallPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function installApp() {
    if (isIos) {
      setShowIosGuide(true);
      return;
    }
    if (!installPrompt) return;

    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setInstallPrompt(null);
  }

  if (isInstalled || (!isIos && !installPrompt)) return null;

  return (
    <>
      <button className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 transition hover:border-emerald-200 hover:bg-emerald-100 max-sm:w-10 max-sm:px-0" type="button" onClick={() => void installApp()}>
        <svg className="h-5 w-5 shrink-0 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] stroke-2" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 2.5v9m0 0 3.5-3.5M10 11.5 6.5 8M3.5 12.5v3a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-3" />
        </svg>
        <span className="max-sm:hidden">Install app</span>
      </button>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-20 grid place-items-center bg-slate-950/80 p-5 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowIosGuide(false);
          }}
        >
          <section
            className="relative max-h-screen w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-7 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
          >
            <button
              className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-xl text-slate-500"
              type="button"
              onClick={() => setShowIosGuide(false)}
              aria-label="Close install instructions"
            >
              ×
            </button>
            <div className="text-xs font-bold tracking-widest text-emerald-800">A LITTLE MORE AT HOME</div>
            <h2 id="install-guide-title" className="mt-2 text-2xl font-bold tracking-tight">Add Nav Sender</h2>
            <p className="mt-1 text-sm text-slate-500">Install it on your iPhone in just a couple taps.</p>
            <ol className="my-6 grid list-none gap-3 p-0 text-sm text-slate-600">
              <li className="flex items-center gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-800">1</span> Tap the <strong className="text-slate-700">Share</strong> button in Safari.</li>
              <li className="flex items-center gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-800">2</span> Choose <strong className="text-slate-700">Add to Home Screen</strong>.</li>
              <li className="flex items-center gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-800">3</span> Tap <strong className="text-slate-700">Add</strong> to finish.</li>
            </ol>
            <button className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-3 text-sm font-bold text-white" type="button" onClick={() => setShowIosGuide(false)}>
              Got it
            </button>
          </section>
        </div>
      )}
    </>
  );
}
