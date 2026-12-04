"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { Brand } from "@/components/brand";
import { InstallAppButton } from "@/components/install-app";
import { AccountControls } from "@/components/account-controls";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faBriefcase,
  faCheck,
  faGear,
  faHouse,
  faLocationArrow,
  faLocationCrosshairs,
  faMagnifyingGlass,
  faPlus,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { faBookmark } from "@fortawesome/free-regular-svg-icons";

type DestinationKind = "HOME" | "WORK" | "SAVED";

type Place = {
  id: string;
  name: string;
  kind: DestinationKind;
  latitude: number;
  longitude: number;
  address?: string | null;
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

const showAddress = (name: string, address?: string | null) =>
  address && address.trim().toLowerCase() !== name.trim().toLowerCase()
    ? address
    : null;

const btnBase =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";

const btnPrimary = `${btnBase} bg-emerald-800 text-white hover:bg-emerald-900`;

const btnSecondary = `${btnBase} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`;

const iconBtn =
  "grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg text-sm text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-700";

const sectionLabel = "text-xs font-semibold tracking-wider text-slate-500";
const fieldLabel = `mb-2 mt-4 block ${sectionLabel}`;

const fieldInput =
  "h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100";

const placeRow =
  "flex min-h-14 w-full items-center rounded-xl border p-2 text-left transition hover:bg-slate-50 cursor-pointer";

const placeTitle =
  "overflow-hidden text-ellipsis whitespace-nowrap text-sm font-semibold text-slate-700";

const placeSub =
  "overflow-hidden text-ellipsis whitespace-nowrap text-xs text-slate-400";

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
  const [status, setStatus] = useState<{
    message: string;
    success: boolean;
  } | null>(null);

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
    const response = await fetch("/api/destinations", {
      cache: "no-store",
    });

    const data = await response.json();

    if (response.status === 401) {
      window.location.replace("/login");
      throw new Error("Your session has expired. Sign in again.");
    }

    if (!response.ok) {
      throw new Error(data.error || "Could not load saved places.");
    }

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

        if (
          settingsResponse.status === 401 ||
          placesResponse.status === 401
        ) {
          window.location.replace("/login");
          return;
        }

        if (!settingsResponse.ok) {
          throw new Error(
            settingsData.error || "Could not load app settings."
          );
        }

        if (!placesResponse.ok) {
          throw new Error(
            placesData.error || "Could not load saved places."
          );
        }

        if (active) {
          setSettings(settingsData);
          setPlaces(placesData);
        }
      } catch (error) {
        if (active) {
          setStatus({
            message:
              error instanceof Error
                ? error.message
                : "Could not load the app.",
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
    if (!mapContainer.current || map.current || !settings?.mapboxToken) {
      return;
    }

    mapboxgl.accessToken = settings.mapboxToken;

    const instance = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [-63.1311, 46.2382],
      zoom: 11,
      attributionControl: true,
    });

    instance.addControl(
      new mapboxgl.NavigationControl(),
      "top-right"
    );

    map.current = instance;

    instance.once("load", () => {
      instance.resize();
    });

    const resizeObserver = new ResizeObserver(() => {
      instance.resize();
    });

    resizeObserver.observe(mapContainer.current);

    return () => {
      resizeObserver.disconnect();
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
      )}.json?access_token=${encodeURIComponent(
        settings.mapboxToken
      )}&limit=6&types=address,poi,place,locality,postcode`
    );

    if (!response.ok) {
      throw new Error("Location search failed.");
    }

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

      if (!found.length) {
        setStatus({
          message: "No locations found.",
          success: false,
        });
      }
    } catch (error) {
      setStatus({
        message:
          error instanceof Error
            ? error.message
            : "Location search failed.",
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

    marker.current = new mapboxgl.Marker({
      color: "#e25b42",
    })
      .setLngLat([location.longitude, location.latitude])
      .addTo(map.current);
  }

  function chooseResult(result: SearchResult) {
    const [longitude, latitude] = result.center;

    chooseLocation({
      latitude,
      longitude,
      name: result.place_name,
      address: result.place_name,
    });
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

      if (!found.length) {
        setModalError("No locations found. Try another search.");
      }
    } catch (error) {
      setModalError(
        error instanceof Error
          ? error.message
          : "Location search failed."
      );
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
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: modalName.trim(),
          kind: modalKind,
          latitude: modalLocation.latitude,
          longitude: modalLocation.longitude,
          address: modalLocation.address ?? modalLocation.name,
        }),
      });

      const data = await response.json();

      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(data.error || "Could not save this place.");
      }

      await loadPlaces();
      setModalOpen(false);

      setStatus({
        message: `${kindTitles[modalKind]} saved.`,
        success: true,
      });
    } catch (error) {
      setModalError(
        error instanceof Error
          ? error.message
          : "Could not save this place."
      );
    } finally {
      setModalSaving(false);
    }
  }

  async function removePlace(id: string) {
    try {
      const response = await fetch(
        `/api/destinations?id=${encodeURIComponent(id)}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(data.error || "Could not remove this place.");
      }

      setPlaces((current) =>
        current.filter((place) => place.id !== id)
      );

      setStatus({
        message: "Saved place removed.",
        success: true,
      });
    } catch (error) {
      setStatus({
        message:
          error instanceof Error
            ? error.message
            : "Could not remove this place.",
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
        headers: {
          "Content-Type": "application/json",
        },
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
        throw new Error(
          data.error || "Could not send this destination."
        );
      }

      setStatus({
        message: "Destination sent to your comma.",
        success: true,
      });
    } catch (error) {
      setStatus({
        message:
          error instanceof Error
            ? error.message
            : "Could not send this destination.",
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
      const response = await fetch("/api/send-destination", {
        method: "DELETE",
      });

      const data = await response.json();

      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Could not clear the destination."
        );
      }

      setDestination(null);
      setQuery("");
      setResults([]);

      marker.current?.remove();
      marker.current = null;

      setStatus({
        message: "Destination cleared from your comma.",
        success: true,
      });
    } catch (error) {
      setStatus({
        message:
          error instanceof Error
            ? error.message
            : "Could not clear the destination.",
        success: false,
      });
    } finally {
      setClearing(false);
    }
  }

  const home = places.find((place) => place.kind === "HOME");
  const work = places.find((place) => place.kind === "WORK");
  const savedPlaces = places.filter(
    (place) => place.kind === "SAVED"
  );

  const selectedPlace = destination
    ? places.find(
        (place) =>
          place.latitude === destination.latitude &&
          place.longitude === destination.longitude
      )
    : undefined;

  const isDestinationSaved = Boolean(selectedPlace);

  const destinationStyle =
    selectedPlace?.kind === "HOME"
      ? {
          card: "border-emerald-200 bg-emerald-50",
          icon: "bg-emerald-100 text-emerald-800",
          label: "text-emerald-800",
        }
      : selectedPlace?.kind === "WORK"
        ? {
            card: "border-orange-200 bg-orange-50",
            icon: "bg-orange-100 text-orange-800",
            label: "text-orange-800",
          }
        : {
            card: "border-blue-200 bg-blue-50",
            icon: "bg-blue-100 text-blue-800",
            label: "text-blue-800",
          };

  const deviceReady = Boolean(
    settings?.hasCommaJwt && settings.dongleId
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-screen-2xl flex-col px-4 pb-6 sm:px-6 lg:px-8">
      <header className="flex h-16 shrink-0 items-center justify-between sm:h-20">
        <Brand />

        <div className="flex items-center gap-2 sm:gap-3">
          <InstallAppButton />
          <AccountControls />

          <span className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600">
            <span
              className={`h-2 w-2 rounded-full ${
                deviceReady ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span className="max-sm:hidden">
              {deviceReady ? "Device ready" : "Setup needed"}
            </span>
          </span>

          <Link
            className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700"
            href="/settings"
            aria-label="Settings"
          >
            <FontAwesomeIcon icon={faGear} className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <section className="flex min-h-[calc(100dvh-5rem)] flex-1 flex-col-reverse overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl lg:min-h-[700px] lg:grid lg:grid-cols-3">
        <aside className="flex min-h-0 min-w-0 flex-1 flex-col bg-white p-5 sm:p-7 lg:col-span-1">
          <div>
            <div className="text-xs font-semibold tracking-wider text-emerald-800">
              YOUR NEXT STOP
            </div>

            <h1 className="mb-2 mt-2 text-3xl font-bold tracking-tight text-slate-800">
              Where to?
            </h1>

            <p className="max-w-72 text-sm leading-relaxed text-slate-500">
              Find a place and send it straight to your car.
            </p>
          </div>

          <form
            className="mt-6 flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-1.5 transition focus-within:border-emerald-300 focus-within:ring-2 focus-within:ring-emerald-100"
            onSubmit={searchMain}
          >
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="h-4 w-4 shrink-0 text-slate-400"
            />

            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a place or address"
              aria-label="Search a place or address"
              className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
            />

            <button
              className="h-9 shrink-0 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
              type="submit"
              disabled={
                searching || !query.trim() || !settings?.mapboxToken
              }
            >
              {searching ? "…" : "Go"}
            </button>
          </form>

          {results.length > 0 && (
            <div className="relative z-10 mt-2 grid overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
              {results.map((result) => (
                <button
                  className="flex items-center gap-3 border-b border-slate-100 bg-white px-3 py-3 text-left text-sm leading-snug text-slate-700 last:border-0 hover:bg-slate-50"
                  key={result.id}
                  type="button"
                  onClick={() => chooseResult(result)}
                >
                  <FontAwesomeIcon
                    icon={faLocationCrosshairs}
                    className="h-4 w-4 shrink-0 text-emerald-800"
                  />
                  <span className="min-w-0">{result.place_name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="my-6 flex items-center justify-between">
            <span className={sectionLabel}>FREQUENT PLACES</span>

            <button
              className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg border border-slate-200 text-sm text-emerald-800 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700"
              type="button"
              onClick={() => openPlaceModal("SAVED")}
              aria-label="Add a place"
            >
              <FontAwesomeIcon icon={faPlus} />
            </button>
          </div>

          <div className="grid gap-2 max-sm:grid-cols-2 max-[400px]:grid-cols-1">
            <button
              className={`${placeRow} ${
                home
                  ? "border-transparent bg-white hover:border-slate-200"
                  : "border-dashed border-slate-200 bg-slate-50"
              }`}
              type="button"
              onClick={() =>
                home ? chooseLocation(home) : openPlaceModal("HOME")
              }
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
                <FontAwesomeIcon icon={faHouse} className="h-4 w-4" />
              </span>

              <span className="ml-3 grid min-w-0 gap-0.5">
                <strong className={placeTitle}>Home</strong>
                <small className={placeSub}>
                  {home?.address ?? "Add your home"}
                </small>
              </span>

              <FontAwesomeIcon
                icon={home ? faLocationArrow : faPlus}
                className="ml-auto h-3.5 w-3.5 shrink-0 pl-2 text-slate-400"
              />
            </button>

            <button
              className={`${placeRow} ${
                work
                  ? "border-transparent bg-white hover:border-slate-200"
                  : "border-dashed border-slate-200 bg-slate-50"
              }`}
              type="button"
              onClick={() =>
                work ? chooseLocation(work) : openPlaceModal("WORK")
              }
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-800">
                <FontAwesomeIcon icon={faBriefcase} className="h-4 w-4" />
              </span>

              <span className="ml-3 grid min-w-0 gap-0.5">
                <strong className={placeTitle}>Work</strong>
                <small className={placeSub}>
                  {work?.address ?? "Add your work"}
                </small>
              </span>

              <FontAwesomeIcon
                icon={work ? faLocationArrow : faPlus}
                className="ml-auto h-3.5 w-3.5 shrink-0 pl-2 text-slate-400"
              />
            </button>

            {savedPlaces.map((place) => (
              <div
                className="flex min-h-14 items-center gap-1 rounded-xl border border-transparent bg-white p-2 hover:border-slate-200 max-sm:col-span-2 max-[400px]:col-span-1"
                key={place.id}
              >
                <button
                  className="flex min-w-0 flex-1 cursor-pointer items-center text-left"
                  type="button"
                  onClick={() => chooseLocation(place)}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-800">
                    <FontAwesomeIcon
                      icon={faLocationCrosshairs}
                      className="h-4 w-4"
                    />
                  </span>

                  <span className="ml-3 grid min-w-0 gap-0.5">
                    <strong className={placeTitle}>{place.name}</strong>
                    <small className={placeSub}>
                      {showAddress(place.name, place.address) ??
                        "Saved place"}
                    </small>
                  </span>
                </button>

                <button
                  className={`${iconBtn} hover:bg-red-50 hover:text-red-700`}
                  type="button"
                  onClick={() => void removePlace(place.id)}
                  aria-label={`Remove ${place.name}`}
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-auto flex flex-col">
            {destination && (
              <div
                className={`mt-5 rounded-2xl border p-4 transition-colors ${destinationStyle.card}`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`grid h-7 w-7 place-items-center rounded-lg text-xs ${destinationStyle.icon}`}
                  >
                    <FontAwesomeIcon icon={faLocationArrow} />
                  </span>

                  <span
                    className={`text-xs font-semibold tracking-wider ${destinationStyle.label}`}
                  >
                    SELECTED DESTINATION
                  </span>

                  {!isDestinationSaved && (
                    <button
                      className={`${iconBtn} ml-auto text-emerald-800/70 hover:bg-emerald-100 hover:text-emerald-900`}
                      type="button"
                      onClick={() =>
                        openPlaceModal("SAVED", destination)
                      }
                      aria-label="Save destination"
                      title="Save destination"
                    >
                      <FontAwesomeIcon icon={faBookmark} />
                    </button>
                  )}
                </div>

                <h2 className="mt-3 line-clamp-2 text-base font-semibold leading-snug text-slate-800">
                  {destination.name}
                </h2>

                {showAddress(
                  destination.name,
                  destination.address
                ) && (
                  <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                    {showAddress(
                      destination.name,
                      destination.address
                    )}
                  </p>
                )}

                <p className="mb-4 mt-1 font-mono text-xs text-slate-500">
                  {destination.latitude.toFixed(5)},{" "}
                  {destination.longitude.toFixed(5)}
                </p>

                <button
                  className={`${btnPrimary} w-full justify-between`}
                  type="button"
                  onClick={sendDestination}
                  disabled={sending || clearing}
                >
                  <span>
                    {sending ? "Sending destination…" : "Send to car"}
                  </span>

                  <FontAwesomeIcon
                    icon={faArrowRight}
                    className="h-3.5 w-3.5"
                  />
                </button>
              </div>
            )}

            {deviceReady && (
              <button
                className={`${btnSecondary} mt-2 w-full`}
                type="button"
                onClick={clearDestination}
                disabled={sending || clearing}
              >
                {clearing
                  ? "Clearing destination…"
                  : "Clear destination on car"}
              </button>
            )}

            {status && (
              <div
                className={`mt-3 rounded-xl px-3 py-2.5 text-sm leading-relaxed ${
                  status.success
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-red-50 text-red-800"
                }`}
                role="status"
              >
                {status.message}
              </div>
            )}

            {!loading && !settings?.mapboxToken && (
              <div className="mt-5 grid gap-1 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
                <strong className="text-base">One quick setup</strong>

                <span className="text-amber-800/80">
                  Add your Mapbox key to search and load the map.
                </span>

                <Link
                  className="mt-1 inline-flex items-center gap-2 font-semibold text-emerald-800"
                  href="/settings"
                >
                  Open settings
                  <FontAwesomeIcon
                    icon={faArrowRight}
                    className="h-3.5 w-3.5"
                  />
                </Link>
              </div>
            )}
          </div>
        </aside>

        <div className="relative h-[200px] min-h-[200px] w-full shrink-0 overflow-hidden bg-emerald-50 lg:col-span-2 lg:h-auto lg:min-h-[600px]">
          <div
            ref={mapContainer}
            className="absolute inset-0 h-full w-full"
          />

          {!settings?.mapboxToken && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-50 via-emerald-50 to-emerald-100 px-6 text-center text-slate-500">
              <div className="grid h-14 w-14 place-items-center rounded-2xl border border-emerald-100 bg-white text-xl text-emerald-800 shadow-lg">
                <FontAwesomeIcon icon={faLocationCrosshairs} />
              </div>

              <strong className="mt-1 text-lg font-semibold text-slate-700">
                Your map, your way.
              </strong>

              <span className="text-sm">
                Connect a Mapbox key to get started.
              </span>

              <Link className={`${btnPrimary} mt-1`} href="/settings">
                Set up your map
                <FontAwesomeIcon
                  icon={faArrowRight}
                  className="h-3.5 w-3.5"
                />
              </Link>
            </div>
          )}

          {settings?.mapboxToken && (
            <div className="absolute left-4 top-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-white/90 px-3 py-2 text-xs font-semibold tracking-wider text-slate-600 shadow-md">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              MAP VIEW
            </div>
          )}

          {loading && (
            <div className="absolute right-4 top-4 rounded-full bg-white/90 px-3 py-2 text-xs text-slate-600">
              Getting things ready…
            </div>
          )}
        </div>
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-10 grid place-items-center bg-slate-950/80 p-5 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setModalOpen(false);
            }
          }}
        >
          <form
            className="relative max-h-screen w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7"
            onSubmit={savePlace}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <button
              className={`${iconBtn} absolute right-4 top-4 bg-slate-100`}
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close dialog"
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>

            <div className="text-xs font-semibold tracking-wider text-emerald-800">
              MAKE IT A REGULAR
            </div>

            <h2
              id="modal-title"
              className="mb-1 mt-2 text-2xl font-bold tracking-tight text-slate-800"
            >
              Save a place
            </h2>

            <p className="mb-5 text-sm text-slate-500">
              Keep the places you visit close at hand.
            </p>

            <label className={fieldLabel} htmlFor="place-kind">
              PLACE TYPE
            </label>

            <select
              className={fieldInput}
              id="place-kind"
              value={modalKind}
              onChange={(event) =>
                setModalKind(event.target.value as DestinationKind)
              }
            >
              <option value="HOME">Home</option>
              <option value="WORK">Work</option>
              <option value="SAVED">Saved place</option>
            </select>

            <label className={fieldLabel} htmlFor="place-name">
              NAME
            </label>

            <input
              id="place-name"
              value={modalName}
              onChange={(event) => setModalName(event.target.value)}
              placeholder={
                modalKind === "HOME"
                  ? "Home"
                  : modalKind === "WORK"
                    ? "Work"
                    : "e.g. Coffee shop"
              }
              maxLength={160}
              required
              className={fieldInput}
            />

            <label className={fieldLabel} htmlFor="place-location">
              LOCATION
            </label>

            <div className="flex gap-2">
              <input
                id="place-location"
                value={modalQuery}
                onChange={(event) => {
                  setModalQuery(event.target.value);
                  setModalLocation(null);
                }}
                placeholder="Search an address or place"
                required
                className={`${fieldInput} min-w-0 flex-1`}
              />

              <button
                className={btnPrimary}
                type="button"
                onClick={() => void searchModal()}
                disabled={modalSearching || !modalQuery.trim()}
              >
                {modalSearching ? "…" : "Find"}
              </button>
            </div>

            {modalLocation && (
              <div className="mt-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm leading-relaxed text-emerald-800">
                <span className="pr-1 font-bold">
                  <FontAwesomeIcon
                    icon={faCheck}
                    className="h-2 w-2"
                  />
                </span>

                {modalLocation.name}
              </div>
            )}

            {modalResults.length > 0 && (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                {modalResults.map((result) => (
                  <button
                    className="flex w-full items-center gap-3 border-b border-slate-100 px-3 py-3 text-left text-sm leading-snug text-slate-700 last:border-0 hover:bg-slate-50"
                    key={result.id}
                    type="button"
                    onClick={() => {
                      const [longitude, latitude] = result.center;

                      const location = {
                        latitude,
                        longitude,
                        name: result.place_name,
                        address: result.place_name,
                      };

                      setModalLocation(location);

                      setModalName(
                        (current) =>
                          current || result.place_name.split(",")[0]
                      );

                      setModalQuery(result.place_name);
                      setModalResults([]);
                    }}
                  >
                    {result.place_name}
                  </button>
                ))}
              </div>
            )}

            {modalError && (
              <div className="mt-2 text-sm text-red-700" role="alert">
                {modalError}
              </div>
            )}

            <div className="mt-6 flex gap-2 sm:justify-end">
              <button
                className={`${btnSecondary} flex-1 sm:flex-none`}
                type="button"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>

              <button
                className={`${btnPrimary} flex-1 sm:flex-none`}
                type="submit"
                disabled={
                  !modalLocation || !modalName.trim() || modalSaving
                }
              >
                {modalSaving ? "Saving…" : "Save place"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}