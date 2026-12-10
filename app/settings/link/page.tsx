"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { AccountControls } from "@/components/account-controls";
import { Brand } from "@/components/brand";
import { InstallAppButton } from "@/components/install-app";
import {
  clearStoredCommaCredentialKey,
  getStoredCommaCredentialKey,
  storeCommaCredentialKey,
  validateCommaCredentialKey,
} from "@/lib/comma-credential-client";

type JsQrResult = { data: string };
type JsQrDecoder = (
  imageData: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { inversionAttempts?: "dontInvert" | "onlyInvert" | "attemptBoth" | "invertFirst" }
) => JsQrResult | null;

declare global {
  interface Window {
    jsQR?: JsQrDecoder;
  }
}

function loadQrDecoder(): Promise<JsQrDecoder> {
  if (window.jsQR) return Promise.resolve(window.jsQR);

  return new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-nav-sender-jsqr="true"]'
    );

    const handleLoad = () => {
      if (window.jsQR) resolve(window.jsQR);
      else reject(new Error("The QR scanner could not be loaded. Check your internet connection and try again."));
    };
    const handleError = () => reject(new Error("Could not load the QR scanner. Check your internet connection and try again."));

    if (existingScript) {
      existingScript.addEventListener("load", handleLoad, { once: true });
      existingScript.addEventListener("error", handleError, { once: true });
      if (window.jsQR) resolve(window.jsQR);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
    script.async = true;
    script.dataset.navSenderJsqr = "true";
    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
    document.head.appendChild(script);
  });
}

export default function LinkBrowserPage() {
  const pathname = usePathname();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanFrameRef = useRef<number | null>(null);
  const scanBusyRef = useRef(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [availableKey, setAvailableKey] = useState<string | null>(null);
  const [imported, setImported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerStarting, setScannerStarting] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);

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

  function stopScanner() {
    if (scanFrameRef.current !== null) {
      cancelAnimationFrame(scanFrameRef.current);
      scanFrameRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    scanBusyRef.current = false;
    setScannerOpen(false);
    setScannerStarting(false);
  }

  function importScannedUrl(rawValue: string) {
    try {
      const scanned = new URL(rawValue);
      if (
        scanned.origin !== window.location.origin ||
        scanned.pathname !== "/settings/link" ||
        !scanned.hash
      ) {
        throw new Error("This QR code is not a Nav Sender browser-link code.");
      }

      const key = decodeURIComponent(scanned.hash.slice(1));
      validateCommaCredentialKey(key);
      stopScanner();

      const currentKey = getStoredCommaCredentialKey();
      if (currentKey && currentKey !== key) {
        setPendingKey(key);
      } else {
        storeCommaCredentialKey(key);
        setImported(true);
        setError(null);
      }
    } catch (cause) {
      setScannerError(
        cause instanceof Error
          ? cause.message
          : "Could not read a valid Nav Sender QR code."
      );
    }
  }

  async function startScanner() {
    setScannerError(null);
    setScannerStarting(true);
    setScannerOpen(true);

    if (!navigator.mediaDevices?.getUserMedia) {
      setScannerStarting(false);
      setScannerError(
        "Camera access is unavailable. Open this page in Safari over HTTPS, then try again."
      );
      return;
    }

    try {
      // Request camera access directly from the button tap. iOS Safari requires
      // this user gesture before it will show the camera permission prompt.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        throw new Error("Could not initialize the camera preview.");
      }

      video.srcObject = stream;
      video.setAttribute("playsinline", "true");
      await video.play();

      // jsQR works in Safari and does not depend on the experimental
      // BarcodeDetector API.
      const decodeQr = await loadQrDecoder();
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Could not initialize the QR scanner.");

      setScannerStarting(false);

      let lastScanAt = 0;
      const scan = (now: number) => {
        if (!streamRef.current) return;

        // Decoding every display frame at the camera's full resolution is
        // unnecessarily expensive on iPhone. Scan a smaller frame about 5
        // times per second instead.
        if (
          now - lastScanAt >= 200 &&
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          lastScanAt = now;
          const scale = Math.min(1, 720 / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);

          try {
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
            const code = decodeQr(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: "attemptBoth",
            });
            if (code?.data) {
              importScannedUrl(code.data);
              return;
            }
          } catch (cause) {
            const detail = cause instanceof Error ? cause.message : String(cause);
            setScannerError(`Scanner error: ${detail}`);
          }
        }

        if (streamRef.current) {
          scanFrameRef.current = requestAnimationFrame(scan);
        }
      };

      scanFrameRef.current = requestAnimationFrame(scan);
    } catch (cause) {
      stopScanner();
      setScannerOpen(true);
      setScannerError(
        cause instanceof Error
          ? cause.name === "NotAllowedError"
            ? "Camera permission was denied. In iPhone Settings, open Safari → Camera and choose Allow, then reload this page and try again."
            : cause.name === "NotFoundError"
              ? "No camera was found on this device."
              : cause.message
          : "Could not start the camera."
      );
    } finally {
      setScannerStarting(false);
    }
  }

  useEffect(() => {
    return () => {
      if (scanFrameRef.current !== null) {
        cancelAnimationFrame(scanFrameRef.current);
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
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

  function clearLocalKey() {
    const confirmed = window.confirm(
      "Clear this browser's local encryption key? Any Comma JWT encrypted with this key will no longer be accessible in this browser. You will need to link another browser or enter your JWT again. Continue?"
    );
    if (!confirmed) return;

    stopScanner();
    clearStoredCommaCredentialKey();
    setAvailableKey(null);
    setShareUrl(null);
    setImported(false);
    setPendingKey(null);
    setError(null);
    setScannerError(null);
  }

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

          {(availableKey || imported || pendingKey) ? (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-800">Local encryption key found</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    This browser already has a key saved. Clear it only if you want to link a different browser key.
                  </p>
                </div>
                <button
                  className="h-10 shrink-0 rounded-lg border border-red-200 bg-white px-4 text-sm font-bold text-red-700 transition hover:bg-red-50"
                  onClick={clearLocalKey}
                  type="button"
                >
                  Clear saved key
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-800">Scan a QR code with this browser</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Open the camera here and point it at the QR code shown on your other browser.
                  </p>
                </div>
                {!scannerOpen ? (
                  <button
                    className="flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-bold text-white transition hover:bg-emerald-900"
                    onClick={() => void startScanner()}
                    type="button"
                  >
                    <span aria-hidden="true">▣</span>
                    Scan QR code
                  </button>
                ) : (
                  <button
                    className="h-10 shrink-0 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700"
                    onClick={stopScanner}
                    type="button"
                  >
                    Close scanner
                  </button>
                )}
              </div>

              {scannerOpen && (
                <div className="mt-4">
                  <div className="relative overflow-hidden rounded-xl bg-slate-950">
                    <video
                      ref={videoRef}
                      className="aspect-[4/3] w-full object-cover"
                      muted
                      playsInline
                    />
                    {scannerStarting && (
                      <div className="absolute inset-0 grid place-items-center bg-slate-950/70 text-sm font-medium text-white">
                        Starting camera…
                      </div>
                    )}
                    {!scannerStarting && !streamRef.current && !scannerError && (
                      <div className="absolute inset-0 grid place-items-center text-sm text-white">
                        Camera is not active.
                      </div>
                    )}
                    {streamRef.current && (
                      <div className="pointer-events-none absolute inset-0 grid place-items-center">
                        <div className="h-44 w-44 rounded-2xl border-2 border-emerald-300 shadow-[0_0_0_999px_rgba(0,0,0,0.28)]" />
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-center text-xs text-slate-500">
                    Hold the QR code steady inside the frame, keep it well lit, and move the phone closer until the code fills most of the frame.
                  </p>
                </div>
              )}

              {scannerError && (
                <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900" role="alert">
                  {scannerError}
                </div>
              )}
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
