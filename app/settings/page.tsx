"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { InstallAppButton } from "@/components/install-app";
import { AccountControls } from "@/components/account-controls";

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
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dongleId, mapboxToken, commaJwt }),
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
    <main className="settings-page">
      <header className="topbar settings-topbar">
        <Brand />
        <div className="topbar-right">
          <InstallAppButton />
          <AccountControls />
          <Link className="back-link" href="/">← Back to map</Link>
        </div>
      </header>

      <section className="settings-content">
        <div className="settings-intro">
          <div className="eyebrow">YOUR CONNECTION</div>
          <h1>Settings</h1>
          <p>Connect your comma device and map. The Comma JWT stays server-side and is never shown back after saving.</p>
        </div>

        <form className="settings-card" onSubmit={saveSettings}>
          <div className="settings-card-title">
            <div className="settings-symbol">⌁</div>
            <div>
              <h2>Device & map</h2>
              <p>These details power destination search and delivery.</p>
            </div>
          </div>

          <label className="field-label" htmlFor="dongle-id">COMMA DEVICE ID</label>
          <input
            id="dongle-id"
            value={dongleId}
            onChange={(event) => setDongleId(event.target.value)}
            placeholder="e.g. 2a4f..."
            maxLength={128}
            autoComplete="off"
          />
          <div className="field-hint">The dongle ID for the device you want to send destinations to.</div>

          <label className="field-label" htmlFor="mapbox-token">MAPBOX PUBLIC TOKEN</label>
          <input
            id="mapbox-token"
            type="password"
            value={mapboxToken}
            onChange={(event) => setMapboxToken(event.target.value)}
            placeholder={settings?.mapboxToken ? "Saved — leave blank to keep current" : "pk.eyJ..."}
            maxLength={512}
            autoComplete="new-password"
          />
          <div className="field-hint">
            {settings?.mapboxToken ? "A Mapbox token is connected." : "Required for the interactive map and place search."}
          </div>

          <label className="field-label" htmlFor="comma-jwt">COMMA JWT</label>
          <input
            id="comma-jwt"
            type="password"
            value={commaJwt}
            onChange={(event) => setCommaJwt(event.target.value)}
            placeholder={settings?.hasCommaJwt ? "Saved — leave blank to keep current" : "Paste your Comma JWT"}
            maxLength={4096}
            autoComplete="new-password"
          />
          <div className="field-hint">
            {settings?.hasCommaJwt ? "Your Comma JWT is connected." : "Used only by the server to securely send destinations."}
          </div>

          {status && (
            <div className={`status-message ${status.success ? "status-success" : "status-error"}`} role="status">
              {status.message}
            </div>
          )}

          <div className="settings-actions">
            <span>{loading ? "Loading settings…" : "Changes are saved to your database."}</span>
            <button type="submit" disabled={saving || loading || !dongleId.trim()}>
              {saving ? "Saving…" : "Save settings"}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </form>

        <div className="privacy-note">
          <span className="privacy-icon">◈</span>
          <span><strong>Private by design.</strong> The Comma JWT is never returned to your browser. The Mapbox token is used by the map to load and search locations.</span>
        </div>
      </section>
    </main>
  );
}
