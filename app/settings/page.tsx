"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { InstallAppButton } from "@/components/install-app";
import { AccountControls } from "@/components/account-controls";
import {
  encryptCommaJwt,
  getOrCreateCommaCredentialKey,
  getStoredCommaCredentialKey,
} from "@/lib/comma-credential-client";

type Settings = {
  dongleId: string;
  mapboxToken: string;
  hasCommaJwt: boolean;
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [dongleId, setDongleId] = useState("");
  const [mapboxToken, setMapboxToken] = useState("");
  const [commaJwt, setCommaJwt] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ message: string; success: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/settings", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        if (!response.ok) throw new Error(data.error || "Could not load settings.");
        if (!active) return;
        setSettings(data);
        setDongleId(data.dongleId);
      })
      .catch((error: unknown) => {
        if (active) {
          setStatus({
            message: error instanceof Error ? error.message : "Could not load settings.",
            success: false,
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function saveSettings(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const requestBody: Record<string, string> = { dongleId, mapboxToken };
      const needsCredential =
        Boolean(commaJwt.trim()) ||
        Boolean(mapboxToken.trim() && mapboxToken.trim() !== settings?.mapboxToken);
      let credentialKey = needsCredential
        ? getStoredCommaCredentialKey()
        : null;
      if (commaJwt.trim()) {
        credentialKey = getOrCreateCommaCredentialKey();
        const encrypted = await encryptCommaJwt(commaJwt.trim(), credentialKey);
        requestBody.encryptedCommaJwt = encrypted.encryptedJwt;
        requestBody.commaJwtIv = encrypted.iv;
      }
      if (credentialKey) requestBody.credentialKey = credentialKey;

      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const data = await response.json();
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(data.error || "Could not save settings.");
      setSettings(data);
      setDongleId(data.dongleId);
      setMapboxToken("");
      setCommaJwt("");
      setStatus({ message: "Settings saved securely.", success: true });
    } catch (error) {
      setStatus({
        message: error instanceof Error ? error.message : "Could not save settings.",
        success: false,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-stone-50 via-emerald-50 to-stone-50 px-4 pb-16 sm:px-6 lg:px-8">
      <header className="mx-auto flex h-16 max-w-7xl items-center justify-between sm:h-20">
        <Brand />
        <div className="flex items-center gap-2 sm:gap-4">
          <InstallAppButton />
          <AccountControls />
        </div>
      </header>

      <section className="mx-auto mt-8 w-full max-w-2xl sm:mt-14">
        <div className="mb-6">
          <div className="text-xs font-bold tracking-widest text-emerald-800">YOUR CONNECTION</div>
          <h1 className="mb-2 mt-2 text-4xl font-bold tracking-tight text-slate-800">Settings</h1>
          <p className="max-w-xl text-sm leading-relaxed text-slate-500">Connect your comma device and map. Your JWT is encrypted in this browser before it is saved.</p>
        </div>

        <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg sm:p-7" onSubmit={saveSettings}>
          <div className="mb-6 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-2xl text-emerald-800">⌁</div>
            <div>
              <h2 className="mb-1 text-base font-bold text-slate-800">Device & map</h2>
              <p className="text-xs text-slate-500">These details power destination search and delivery.</p>
            </div>
          </div>

          <label className="mb-2 mt-5 block text-xs font-bold tracking-widest text-slate-500" htmlFor="dongle-id">COMMA DEVICE ID</label>
          <input
            id="dongle-id"
            value={dongleId}
            onChange={(event) => setDongleId(event.target.value)}
            placeholder="e.g. 2a4f..."
            maxLength={128}
            autoComplete="off"
            className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-700 outline-none placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
          />
          <div className="mt-1.5 text-xs text-slate-400">The dongle ID for the device you want to send destinations to.</div>

          <label className="mb-2 mt-5 block text-xs font-bold tracking-widest text-slate-500" htmlFor="mapbox-token">MAPBOX PUBLIC TOKEN</label>
          <input
            id="mapbox-token"
            type="password"
            value={mapboxToken}
            onChange={(event) => setMapboxToken(event.target.value)}
            placeholder={settings?.mapboxToken ? "Saved — leave blank to keep current" : "pk.eyJ..."}
            maxLength={512}
            autoComplete="new-password"
            className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-700 outline-none placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
          />
          <div className="mt-1.5 text-xs text-slate-400">
            {settings?.mapboxToken ? "A Mapbox token is connected." : "Required for the interactive map and place search."}
          </div>

          <label className="mb-2 mt-5 block text-xs font-bold tracking-widest text-slate-500" htmlFor="comma-jwt">COMMA JWT</label>
          <input
            id="comma-jwt"
            type="password"
            value={commaJwt}
            onChange={(event) => setCommaJwt(event.target.value)}
            placeholder={settings?.hasCommaJwt ? "Saved — leave blank to keep current" : "Paste your Comma JWT"}
            maxLength={4096}
            autoComplete="new-password"
            className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-700 outline-none placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
          />
          <div className="mt-1.5 text-xs text-slate-400">
            {settings?.hasCommaJwt
              ? "Your JWT is encrypted in the database. This browser's local key is needed to use it."
              : "Validated with Comma, then encrypted before it is saved."}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
            <a
              className="text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
              href="https://useradmin.comma.ai/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Get your Comma JWT
            </a>
            <Link
              className="text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
              href="/settings/link"
            >
              Link another browser with QR
            </Link>
          </div>

          {status && (
            <div className={`mt-3 rounded-lg px-3 py-2.5 text-xs leading-relaxed ${status.success ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`} role="status">
              {status.message}
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-5 max-sm:items-start max-sm:flex-col">
            <span className="text-xs text-slate-400">{loading ? "Loading settings…" : "The JWT is encrypted before it reaches the database."}</span>
            <div className="flex items-center gap-4 max-sm:w-full max-sm:justify-between">
              <Link
                className="text-sm font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                href="/"
              >
                Back to map
              </Link>
              <button className="flex h-11 items-center gap-3 rounded-lg bg-emerald-800 px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={saving || loading || !dongleId.trim()}>
                {saving ? "Saving…" : "Save settings"}
                <span className="text-lg" aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </form>
      </section>
    </main>
  );
}
