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
      <button className="install-app-button" type="button" onClick={() => void installApp()}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 2.5v9m0 0 3.5-3.5M10 11.5 6.5 8M3.5 12.5v3a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-3" />
        </svg>
        <span>Install app</span>
      </button>

      {showIosGuide && (
        <div
          className="modal-backdrop install-guide-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowIosGuide(false);
          }}
        >
          <section
            className="place-modal install-guide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
          >
            <button
              className="modal-close"
              type="button"
              onClick={() => setShowIosGuide(false)}
              aria-label="Close install instructions"
            >
              ×
            </button>
            <div className="eyebrow">A LITTLE MORE AT HOME</div>
            <h2 id="install-guide-title">Add Nav Sender</h2>
            <p>Install it on your iPhone in just a couple taps.</p>
            <ol>
              <li><span>1</span> Tap the <strong>Share</strong> button in Safari.</li>
              <li><span>2</span> Choose <strong>Add to Home Screen</strong>.</li>
              <li><span>3</span> Tap <strong>Add</strong> to finish.</li>
            </ol>
            <button className="modal-save install-guide-done" type="button" onClick={() => setShowIosGuide(false)}>
              Got it
            </button>
          </section>
        </div>
      )}
    </>
  );
}
