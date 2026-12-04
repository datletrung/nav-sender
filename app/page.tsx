"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { Brand } from "@/components/brand";
import { InstallAppButton } from "@/components/install-app";
import { AccountControls } from "@/components/account-controls";
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGear } from '@fortawesome/free-solid-svg-icons';

type DestinationKind = "HOME" | "WORK" | "SAVED";
type Place = {
  id: string;
  name: string;
  kind: DestinationKind;
  latitude: number;
  longitude: number;
};
type Location = Omit<Place, "id" | "kind">;
type SearchResult = {
  id: string;
  place_name: string;
  center: [number, number];
};
type Settings = {
  dongleId: string;
  mapboxToken: string;
  hasCommaJwt: boolean;
};

const kindTitles: Record<DestinationKind, string> = {
  HOME: "Home",
  WORK: "Work",
  SAVED: "Saved place",
};

export default function Home() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const marker = useRef<mapboxgl.Marker | null>(null);

  const [settings, setSettings] = useState<Settings | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [destination, setDestination] = useState<Location | null>(null);
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [status, setStatus] = useState<{ message: string; success: boolean } | null>(null);

  const [modalKind, setModalKind] = useState<DestinationKind>("SAVED");
  const [modalName, setModalName] = useState("");
  const [modalQuery, setModalQuery] = useState("");
  const [modalLocation, setModalLocation] = useState<Location | null>(null);
  const [modalResults, setModalResults] = useState<SearchResult[]>([]);
  const [modalSearching, setModalSearching] = useState(false);
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const loadPlaces = useCallback(async () => {
    const response = await fetch("/api/destinations", { cache: "no-store" });
    const data = await response.json();
    if (response.status === 401) {
      window.location.replace("/login");
      throw new Error("Your session has expired. Sign in again.");
    }
    if (!response.ok) throw new Error(data.error || "Could not load saved places.");
    setPlaces(data);
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [settingsResponse, placesResponse] = await Promise.all([
          fetch("/api/settings", { cache: "no-store" }),
          fetch("/api/destinations", { cache: "no-store" }),
        ]);
        const settingsData = await settingsResponse.json();
        const placesData = await placesResponse.json();

        if (settingsResponse.status === 401 || placesResponse.status === 401) {
          window.location.replace("/login");
          return;
        }
        if (!settingsResponse.ok) {
          throw new Error(settingsData.error || "Could not load app settings.");
        }
        if (!placesResponse.ok) {
          throw new Error(placesData.error || "Could not load saved places.");
        }
        if (active) {
          setSettings(settingsData);
          setPlaces(placesData);
        }
      } catch (error) {
        if (active) {
          setStatus({
            message: error instanceof Error ? error.message : "Could not load the app.",
            success: false,
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mapContainer.current || map.current || !settings?.mapboxToken) return;

    mapboxgl.accessToken = settings.mapboxToken;
    const instance = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [-63.1311, 46.2382],
      zoom: 11,
    });

    instance.addControl(new mapboxgl.NavigationControl(), "top-right");
    map.current = instance;

    return () => {
      marker.current?.remove();
      instance.remove();
      map.current = null;
      marker.current = null;
    };
  }, [settings?.mapboxToken]);

  const search = async (value: string) => {
    if (!settings?.mapboxToken || !value.trim()) return [];
    const response = await fetch(
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
        value
      )}.json?access_token=${encodeURIComponent(settings.mapboxToken)}&limit=6&types=address,poi,place,locality,postcode`
    );
    if (!response.ok) throw new Error("Location search failed.");
    const data = await response.json();
    return (data.features || []) as SearchResult[];
  };

  async function searchMain(event: React.FormEvent) {
    event.preventDefault();
    setSearching(true);
    setStatus(null);
    try {
      const found = await search(query);
      setResults(found);
      if (!found.length) setStatus({ message: "No locations found.", success: false });
    } catch (error) {
      setStatus({
        message: error instanceof Error ? error.message : "Location search failed.",
        success: false,
      });
    } finally {
      setSearching(false);
    }
  }

  function chooseLocation(location: Location) {
    setDestination(location);
    setQuery(location.name);
    setResults([]);
    setStatus(null);
    if (!map.current) return;

    map.current.flyTo({
      center: [location.longitude, location.latitude],
      zoom: 15,
      essential: true,
    });
    marker.current?.remove();
    marker.current = new mapboxgl.Marker({ color: "#e25b42" })
      .setLngLat([location.longitude, location.latitude])
      .addTo(map.current);
  }

  function chooseResult(result: SearchResult) {
    const [longitude, latitude] = result.center;
    chooseLocation({ latitude, longitude, name: result.place_name });
  }

  function openPlaceModal(kind: DestinationKind, place?: Location) {
    setModalKind(kind);
    setModalName(place?.name ?? "");
    setModalQuery(place?.name ?? "");
    setModalLocation(place ?? null);
    setModalResults([]);
    setModalError("");
    setModalOpen(true);
  }

  async function searchModal() {
    setModalSearching(true);
    setModalError("");
    try {
      const found = await search(modalQuery);
      setModalResults(found);
      if (!found.length) setModalError("No locations found. Try another search.");
    } catch (error) {
      setModalError(error instanceof Error ? error.message : "Location search failed.");
    } finally {
      setModalSearching(false);
    }
  }

  async function savePlace(event: React.FormEvent) {
    event.preventDefault();
    if (!modalLocation || !modalName.trim() || modalSaving) return;

    setModalSaving(true);
    setModalError("");
    try {
      const response = await fetch("/api/destinations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: modalName.trim(),
          kind: modalKind,
          latitude: modalLocation.latitude,
          longitude: modalLocation.longitude,
        }),
      });
      const data = await response.json();
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(data.error || "Could not save this place.");

      await loadPlaces();
      setModalOpen(false);
      setStatus({ message: `${kindTitles[modalKind]} saved.`, success: true });
    } catch (error) {
      setModalError(error instanceof Error ? error.message : "Could not save this place.");
    } finally {
      setModalSaving(false);
    }
  }

  async function removePlace(id: string) {
    try {
      const response = await fetch(`/api/destinations?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(data.error || "Could not remove this place.");
      setPlaces((current) => current.filter((place) => place.id !== id));
      setStatus({ message: "Saved place removed.", success: true });
    } catch (error) {
      setStatus({
        message: error instanceof Error ? error.message : "Could not remove this place.",
        success: false,
      });
    }
  }

  async function sendDestination() {
    if (!destination || sending || clearing) return;
    setSending(true);
    setStatus(null);
    try {
      const response = await fetch("/api/send-destination", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: destination.latitude,
          longitude: destination.longitude,
        }),
      });
      const data = await response.json();
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Could not send this destination.");
      }
      setStatus({ message: "Destination sent to your comma.", success: true });
    } catch (error) {
      setStatus({
        message: error instanceof Error ? error.message : "Could not send this destination.",
        success: false,
      });
    } finally {
      setSending(false);
    }
  }

  async function clearDestination() {
    if (sending || clearing) return;
    setClearing(true);
    setStatus(null);
    try {
      const response = await fetch("/api/send-destination", { method: "DELETE" });
      const data = await response.json();
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Could not clear the destination.");
      }
      setDestination(null);
      setQuery("");
      setResults([]);
      marker.current?.remove();
      marker.current = null;
      setStatus({ message: "Destination cleared from your comma.", success: true });
    } catch (error) {
      setStatus({
        message: error instanceof Error ? error.message : "Could not clear the destination.",
        success: false,
      });
    } finally {
      setClearing(false);
    }
  }

  const home = places.find((place) => place.kind === "HOME");
  const work = places.find((place) => place.kind === "WORK");
  const savedPlaces = places.filter((place) => place.kind === "SAVED");

  return (
    <main className="app-shell">
      <header className="topbar">
        <Brand />
        <div className="topbar-right">
          <InstallAppButton />
          <AccountControls />
          <span className="device-pill">
            <span className={`device-indicator ${settings?.hasCommaJwt && settings.dongleId ? "is-ready" : ""}`} />
            {settings?.hasCommaJwt && settings.dongleId ? "Device ready" : "Setup needed"}
          </span>
          <Link className="settings-link" href="/settings" aria-label="Settings">
            <FontAwesomeIcon icon={faGear} className="w-2 h-2 text-gray-500"/>
          </Link>
        </div>
      </header>

      <section className="workspace">
        <aside className="sidebar">
          <div className="sidebar-heading">
            <div className="eyebrow">YOUR NEXT STOP</div>
            <h1>Where to?</h1>
            <p>Find a place and send it straight to your car.</p>
          </div>

          <form className="search-form" onSubmit={searchMain}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.5 4.5" />
            </svg>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a place or address"
              aria-label="Search a place or address"
            />
            <button type="submit" disabled={searching || !query.trim() || !settings?.mapboxToken}>
              {searching ? "…" : "Go"}
            </button>
          </form>

          {results.length > 0 && (
            <div className="search-results">
              {results.map((result) => (
                <button key={result.id} type="button" onClick={() => chooseResult(result)}>
                  <span className="result-pin">⌖</span>
                  <span>{result.place_name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="section-title">
            <span>FREQUENT PLACES</span>
            <button type="button" onClick={() => openPlaceModal("SAVED")} aria-label="Add a place">
              +
            </button>
          </div>
          <div className="quick-places">
            <button
              className={`quick-place ${home ? "" : "quick-place-empty"}`}
              type="button"
              onClick={() => home ? chooseLocation(home) : openPlaceModal("HOME")}
            >
              <span className="place-icon home-icon">⌂</span>
              <span className="quick-place-copy">
                <strong>Home</strong>
                <small>{home?.name ?? "Add your home"}</small>
              </span>
              <span className="place-arrow">{home ? "↗" : "+"}</span>
            </button>
            <button
              className={`quick-place ${work ? "" : "quick-place-empty"}`}
              type="button"
              onClick={() => work ? chooseLocation(work) : openPlaceModal("WORK")}
            >
              <span className="place-icon work-icon">▦</span>
              <span className="quick-place-copy">
                <strong>Work</strong>
                <small>{work?.name ?? "Add your work"}</small>
              </span>
              <span className="place-arrow">{work ? "↗" : "+"}</span>
            </button>
            {savedPlaces.map((place) => (
              <div className="quick-place saved-place" key={place.id}>
                <button type="button" onClick={() => chooseLocation(place)}>
                  <span className="place-icon saved-icon">⌖</span>
                  <span className="quick-place-copy">
                    <strong>{place.name}</strong>
                    <small>Saved place</small>
                  </span>
                </button>
                <button
                  className="remove-place"
                  type="button"
                  onClick={() => void removePlace(place.id)}
                  aria-label={`Remove ${place.name}`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div className="sidebar-bottom">
            {destination && (
              <div className="selected-card">
                <div className="selected-head">
                  <span className="selected-icon">↗</span>
                  <span>SELECTED DESTINATION</span>
                  <button type="button" onClick={() => openPlaceModal("SAVED", destination)} aria-label="Save destination">
                    ☆
                  </button>
                </div>
                <h2>{destination.name}</h2>
                <p>{destination.latitude.toFixed(5)}, {destination.longitude.toFixed(5)}</p>
                <button className="send-button" type="button" onClick={sendDestination} disabled={sending || clearing}>
                  <span>{sending ? "Sending destination…" : "Send to car"}</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            )}

            {settings?.hasCommaJwt && settings.dongleId && (
              <button className="clear-button" type="button" onClick={clearDestination} disabled={sending || clearing}>
                {clearing ? "Clearing destination…" : "Clear destination on car"}
              </button>
            )}

            {status && (
              <div className={`status-message ${status.success ? "status-success" : "status-error"}`} role="status">
                {status.message}
              </div>
            )}

            {!loading && !settings?.mapboxToken && (
              <div className="setup-note">
                <strong>One quick setup</strong>
                <span>Add your Mapbox key to search and load the map.</span>
                <Link href="/settings">Open settings →</Link>
              </div>
            )}

            <div className="sidebar-footer">
              <span className="footer-dot" />
              <span>Private navigation, made simple.</span>
            </div>
          </div>
        </aside>

        <div className="map-panel">
          <div className="map-canvas" ref={mapContainer} />
          {!settings?.mapboxToken && (
            <div className="map-empty">
              <div className="map-empty-icon">⌖</div>
              <strong>Your map, your way.</strong>
              <span>Connect a Mapbox key to get started.</span>
              <Link href="/settings">Set up your map <span aria-hidden="true">→</span></Link>
            </div>
          )}
          {settings?.mapboxToken && (
            <>
              <div className="map-caption"><span className="map-caption-dot" /> MAP VIEW</div>
              <div className="map-attribution">Map data © Mapbox</div>
            </>
          )}
          {loading && <div className="loading-pill">Getting things ready…</div>}
        </div>
      </section>

      {modalOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setModalOpen(false);
        }}>
          <form className="place-modal" onSubmit={savePlace} role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close" type="button" onClick={() => setModalOpen(false)} aria-label="Close dialog">×</button>
            <div className="eyebrow">MAKE IT A REGULAR</div>
            <h2 id="modal-title">Save a place</h2>
            <p>Keep the places you visit close at hand.</p>

            <label className="field-label" htmlFor="place-kind">PLACE TYPE</label>
            <select id="place-kind" value={modalKind} onChange={(event) => setModalKind(event.target.value as DestinationKind)}>
              <option value="HOME">Home</option>
              <option value="WORK">Work</option>
              <option value="SAVED">Saved place</option>
            </select>

            <label className="field-label" htmlFor="place-name">NAME</label>
            <input
              id="place-name"
              value={modalName}
              onChange={(event) => setModalName(event.target.value)}
              placeholder={modalKind === "HOME" ? "Home" : modalKind === "WORK" ? "Work" : "e.g. Coffee shop"}
              maxLength={160}
              required
            />

            <label className="field-label" htmlFor="place-location">LOCATION</label>
            <div className="modal-search-row">
              <input
                id="place-location"
                value={modalQuery}
                onChange={(event) => {
                  setModalQuery(event.target.value);
                  setModalLocation(null);
                }}
                placeholder="Search an address or place"
                required
              />
              <button type="button" onClick={() => void searchModal()} disabled={modalSearching || !modalQuery.trim()}>
                {modalSearching ? "…" : "Find"}
              </button>
            </div>

            {modalLocation && (
              <div className="chosen-location"><span>✓</span> {modalLocation.name}</div>
            )}
            {modalResults.length > 0 && (
              <div className="modal-results">
                {modalResults.map((result) => (
                  <button
                    key={result.id}
                    type="button"
                    onClick={() => {
                      const [longitude, latitude] = result.center;
                      const location = { latitude, longitude, name: result.place_name };
                      setModalLocation(location);
                      setModalName((current) => current || result.place_name.split(",")[0]);
                      setModalQuery(result.place_name);
                      setModalResults([]);
                    }}
                  >
                    {result.place_name}
                  </button>
                ))}
              </div>
            )}
            {modalError && <div className="modal-error" role="alert">{modalError}</div>}

            <div className="modal-actions">
              <button className="modal-cancel" type="button" onClick={() => setModalOpen(false)}>Cancel</button>
              <button className="modal-save" type="submit" disabled={!modalLocation || !modalName.trim() || modalSaving}>
                {modalSaving ? "Saving…" : "Save place"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
