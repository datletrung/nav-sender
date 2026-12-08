"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { AccountControls } from "@/components/account-controls";
import { Brand } from "@/components/brand";
import { InstallAppButton } from "@/components/install-app";
import {
  getStoredCommaCredentialKey,
  storeCommaCredentialKey,
  validateCommaCredentialKey,
} from "@/lib/comma-credential-client";

export default function LinkBrowserPage() {
  const pathname = usePathname();
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [availableKey, setAvailableKey] = useState<string | null>(null);
  const [imported, setImported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadTransfer() {
      await Promise.resolve();
      if (!active) return;

      const hash = window.location.hash.slice(1);
      if (hash) {
        try {
          const key = decodeURIComponent(hash);
          validateCommaCredentialKey(key);
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${window.location.search}`
          );
          const currentKey = getStoredCommaCredentialKey();
          if (currentKey && currentKey !== key) {
            setPendingKey(key);
          } else {
            storeCommaCredentialKey(key);
            setImported(true);
          }
        } catch {
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${window.location.search}`
          );
          setError("This QR code did not contain a valid Comma key.");
        }
        return;
      }

      try {
        const key = getStoredCommaCredentialKey();
        if (!key) {
          setError(
            "This browser has no saved Comma key. Open this page on the browser that has your JWT saved, or scan its QR code here."
          );
          return;
        }

        setAvailableKey(key);
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not read the local Comma key."
        );
      }
    }

    void loadTransfer();
    return () => {
      active = false;
    };
  }, []);

  useLayoutEffect(() => {
    setShareUrl(null);
  }, [pathname]);

  useEffect(() => {
    const hideQr = () => setShareUrl(null);

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") {
        hideQr();
      }
    };

    window.addEventListener("pagehide", hideQr);
    window.addEventListener("pageshow", hideQr);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("pagehide", hideQr);
      window.removeEventListener("pageshow", hideQr);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  function revealQrCode() {
    if (!availableKey) return;
    const transferUrl = new URL("/settings/link", window.location.origin);
    transferUrl.hash = availableKey;
    setShareUrl(transferUrl.toString());
  }

  function importPendingKey() {
    if (!pendingKey) return;
    try {
      storeCommaCredentialKey(pendingKey);
      setPendingKey(null);
      setImported(true);
      setError(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save the Comma key in this browser."
      );
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-stone-50 via-emerald-50 to-stone-50 px-4 pb-16 sm:px-6 lg:px-8">
      <header className="mx-auto flex h-16 max-w-7xl items-center justify-between sm:h-20">
        <Brand />
        <div className="flex items-center gap-2 sm:gap-4">
          <InstallAppButton />
          <AccountControls />
          <Link
            className="text-sm font-semibold text-slate-600 hover:text-emerald-800"
            href="/settings"
          >
            Settings
          </Link>
        </div>
      </header>

      <section className="mx-auto mt-8 w-full max-w-xl sm:mt-14">
        <div className="mb-6">
          <div className="text-xs font-bold tracking-widest text-emerald-800">
            BROWSER LINK
          </div>
          <h1 className="mb-2 mt-2 text-4xl font-bold tracking-tight text-slate-800">
            Link another browser
          </h1>
          <p className="text-sm leading-relaxed text-slate-500">
            Scan this code with the other device&apos;s camera to save the same
            local encryption key in that browser.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg sm:p-7">
          {availableKey && !shareUrl && (
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="relative isolate">
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none rounded-xl border border-slate-100 bg-white p-3 opacity-45 blur-[5px]"
                >
                  <QRCodeSVG
                    value="nav-sender-transfer-code-placeholder"
                    size={240}
                    level="M"
                  />
                </div>
                <div className="absolute inset-0 grid place-items-center rounded-xl bg-white/25 p-3 backdrop-blur-[2px]">
                  <button
                    className="rounded-xl border border-white/60 bg-emerald-800 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/15 backdrop-blur-xl transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 cursor-pointer"
                    onClick={revealQrCode}
                    type="button"
                  >
                    Confirm and reveal QR
                  </button>
                </div>
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-slate-600">
                The QR contains your private key. Reveal it only when the other
                device is ready to scan.
              </p>
            </div>
          )}

          {shareUrl && (
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="rounded-xl border border-slate-100 bg-white p-3">
                <QRCodeSVG value={shareUrl} size={240} level="M" />
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-slate-600">
                This code contains your private key. Only scan it with a browser
                you trust. The key is carried in the URL fragment and is not
                included in the page request.
              </p>
            </div>
          )}

          {imported && (
            <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              Key saved in this browser. Sign in to your account, then use Nav
              Sender as usual.
            </div>
          )}

          {pendingKey && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <p>
                This browser already has a different local key. Replacing it
                may make its currently saved Comma JWT unusable here.
              </p>
              <div className="mt-3 flex gap-3">
                <button
                  className="rounded-lg bg-amber-900 px-3 py-2 font-semibold text-white"
                  onClick={importPendingKey}
                  type="button"
                >
                  Replace local key
                </button>
                <button
                  className="rounded-lg border border-amber-300 px-3 py-2 font-semibold"
                  onClick={() => setPendingKey(null)}
                  type="button"
                >
                  Keep current key
                </button>
              </div>
            </div>
          )}

          {error && (
            <div
              className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900"
              role="status"
            >
              {error}
            </div>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
            The QR transfers only the key. It does not copy your JWT or account
            session. The key is still sent over HTTPS to Nav Sender&apos;s API
            when needed to unlock the saved JWT for a Comma request.
          </div>

          <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold">
            <Link
              className="text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
              href="/settings"
            >
              Back to settings
            </Link>
            {imported && (
              <Link
                className="text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                href="/"
              >
                Continue to map
              </Link>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
