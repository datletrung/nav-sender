
"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { InstallAppButton } from "@/components/install-app";
import { AccountControls } from "@/components/account-controls";
import { getStoredCommaCredentialKey } from "@/lib/comma-credential-client";
import {
  NavigationMap,
  type PlannedRoute,
} from "@/components/navigation-map";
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

type NavWaypoint = {
  latitude: number;
  longitude: number;
  via: boolean;
};

const MAX_ROUTE_WAYPOINTS = 20;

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

const SEARCH_DEBOUNCE = 1200;

/**
 * Convert a selected Mapbox route into Nav Alpha waypoints.
 *
 * Mapbox coordinates use:
 *   [longitude, latitude]
 *
 * Nav Alpha expects:
 *   { latitude, longitude, via }
 *
 * The first coordinate is the vehicle's starting position.
 * The final coordinate is the destination, which is sent separately.
 *
 * Intermediate coordinates are route-shaping points, so via is true.
 * We limit the number of points to avoid exceeding the Nav Alpha limit.
 */
function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const earthRadius = 6371000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(h));
}

/**
 * Project the latest vehicle position onto the selected route and sample
 * only the remaining route geometry. Returns null when the vehicle is
 * sufficiently far from the selected route that it should be replanned.
 */
function buildRouteWaypoints(
  route: PlannedRoute | null,
  location: { latitude: number; longitude: number },
  maxWaypoints = MAX_ROUTE_WAYPOINTS
): NavWaypoint[] | null {
  if (!route || !Array.isArray(route.coordinates) || route.coordinates.length < 2) {
    return [];
  }

  const coordinates = route.coordinates.filter(
    (point) =>
      Array.isArray(point) &&
      point.length >= 2 &&
      Number.isFinite(point[0]) &&
      Number.isFinite(point[1])
  );
  if (coordinates.length < 2 || maxWaypoints <= 0) return [];

  const referenceLat = (location.latitude * Math.PI) / 180;
  const metersPerDegreeLat = 111320;
  const metersPerDegreeLon = 111320 * Math.cos(referenceLat);
  const project = (point: [number, number]) => ({
    x: (point[0] - location.longitude) * metersPerDegreeLon,
    y: (point[1] - location.latitude) * metersPerDegreeLat,
  });

  const projected = coordinates.map(project);
  let nearestDistance = Number.POSITIVE_INFINITY;
  let nearestSegment = 0;
  let nearestT = 0;

  for (let i = 0; i < projected.length - 1; i++) {
    const a = projected[i];
    const b = projected[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lengthSquared));
    const x = a.x + t * dx;
    const y = a.y + t * dy;
    const distance = Math.hypot(x, y);

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestSegment = i;
      nearestT = t;
    }
  }

  if (nearestDistance > 150) return null;

  const remaining: [number, number][] = [];
  const start = coordinates[nearestSegment];
  const end = coordinates[nearestSegment + 1];
  remaining.push([
    start[0] + (end[0] - start[0]) * nearestT,
    start[1] + (end[1] - start[1]) * nearestT,
  ]);
  remaining.push(...coordinates.slice(nearestSegment + 1));

  if (remaining.length <= 2) return [];

  const cumulative = [0];
  for (let i = 1; i < remaining.length; i++) {
    cumulative.push(
      cumulative[i - 1] +
        distanceMeters(
          { latitude: remaining[i - 1][1], longitude: remaining[i - 1][0] },
          { latitude: remaining[i][1], longitude: remaining[i][0] }
        )
    );
  }

  const total = cumulative[cumulative.length - 1];
  if (total <= 0) return [];

  const count = Math.min(maxWaypoints, remaining.length - 2);
  const waypoints: NavWaypoint[] = [];
  for (let i = 1; i <= count; i++) {
    const target = (total * i) / (count + 1);
    let segment = 1;
    while (segment < cumulative.length - 1 && cumulative[segment] < target) {
      segment++;
    }

    const segmentStart = cumulative[segment - 1];
    const segmentLength = cumulative[segment] - segmentStart;
    const t = segmentLength > 0 ? (target - segmentStart) / segmentLength : 0;
    const [lon1, lat1] = remaining[segment - 1];
    const [lon2, lat2] = remaining[segment];

    waypoints.push({
      latitude: lat1 + (lat2 - lat1) * t,
      longitude: lon1 + (lon2 - lon1) * t,
      via: true,
    });
  }

  return waypoints;
}

export default function Home() {
  const [destination, setDestination] = useState<Location | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<PlannedRoute | null>(null);

  const skipNextMainSearch = useRef(false);

  // Main search request management.
  const mainSearchController = useRef<AbortController | null>(null);
  const mainSearchInFlight = useRef<string | null>(null);
  const mainSearchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modal search request management.
  const modalSearchController = useRef<AbortController | null>(null);
  const modalSearchInFlight = useRef<string | null>(null);
  const modalSearchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [settings, setSettings] = useState<Settings | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);

  const [status, setStatus] = useState<{
    message: string;
    success: boolean;
  } | null>(null);

  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
    timestamp: number;
    heading: number | null;
    speed: number | null;
  } | null>(null);
  const userLocationRef = useRef<typeof userLocation>(null);

  const [modalKind, setModalKind] = useState<DestinationKind>("SAVED");
  const [modalName, setModalName] = useState("");
  const [modalQuery, setModalQuery] = useState("");
  const [modalLocation, setModalLocation] = useState<Location | null>(null);
  const [modalResults, setModalResults] = useState<SearchResult[]>([]);
  const [modalSearching, setModalSearching] = useState(false);
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  // --------------------------------------------------
  // LOAD SAVED PLACES
  // --------------------------------------------------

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

  // --------------------------------------------------
  // USER LOCATION
  // --------------------------------------------------

  useEffect(() => {
    if (!navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const latest = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          timestamp: position.timestamp,
          heading: position.coords.heading,
          speed: position.coords.speed,
        };
        userLocationRef.current = latest;
        setUserLocation(latest);
      },
      (error) => {
        console.warn("Could not watch user location:", error.message);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // --------------------------------------------------
  // MAPBOX SEARCH FUNCTION
  // --------------------------------------------------

  const search = useCallback(
    async (
      value: string,
      signal?: AbortSignal
    ): Promise<SearchResult[]> => {
      if (!settings?.mapboxToken || !value.trim()) return [];

      const params = new URLSearchParams({
        access_token: settings.mapboxToken,
        limit: "6",
        types: "address,poi,place,locality,postcode",
      });

      const latestLocation = userLocationRef.current;
      if (latestLocation) {
        params.set(
          "proximity",
          `${latestLocation.longitude},${latestLocation.latitude}`
        );
      }

      const response = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
          value
        )}.json?${params.toString()}`,
        { signal }
      );

      if (!response.ok) {
        throw new Error("Location search failed.");
      }

      const data = await response.json();

      return (data.features || []) as SearchResult[];
    },
    [settings?.mapboxToken]
  );

  // --------------------------------------------------
  // MAIN SEARCH EXECUTION
  // --------------------------------------------------

  const runMainSearch = useCallback(
    async (value: string) => {
      const normalized = value.trim();

      if (
        normalized.length < 3 ||
        !settings?.mapboxToken
      ) {
        return;
      }

      // Prevent duplicate requests.
      if (mainSearchInFlight.current === normalized) {
        return;
      }

      // Cancel a pending debounce.
      if (mainSearchTimeout.current) {
        clearTimeout(mainSearchTimeout.current);
        mainSearchTimeout.current = null;
      }

      // Cancel an older request.
      mainSearchController.current?.abort();

      const controller = new AbortController();

      mainSearchController.current = controller;
      mainSearchInFlight.current = normalized;

      setSearching(true);
      setResults([]);

      try {
        const found = await search(normalized, controller.signal);

        if (!controller.signal.aborted) {
          setResults(found);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResults([]);
          console.error("Location search failed:", error);
        }
      } finally {
        // Only the current request can update the search state.
        if (mainSearchController.current === controller) {
          mainSearchController.current = null;
          mainSearchInFlight.current = null;
          setSearching(false);
        }
      }
    },
    [search, settings?.mapboxToken]
  );

  // --------------------------------------------------
  // MODAL SEARCH EXECUTION
  // --------------------------------------------------

  const runModalSearch = useCallback(
    async (value: string) => {
      const normalized = value.trim();

      if (
        !modalOpen ||
        modalLocation ||
        normalized.length < 3 ||
        !settings?.mapboxToken
      ) {
        return;
      }

      // Prevent duplicate requests.
      if (modalSearchInFlight.current === normalized) {
        return;
      }

      // Cancel pending debounce.
      if (modalSearchTimeout.current) {
        clearTimeout(modalSearchTimeout.current);
        modalSearchTimeout.current = null;
      }

      // Cancel previous request.
      modalSearchController.current?.abort();

      const controller = new AbortController();

      modalSearchController.current = controller;
      modalSearchInFlight.current = normalized;

      setModalSearching(true);
      setModalError("");
      setModalResults([]);

      try {
        const found = await search(normalized, controller.signal);

        if (!controller.signal.aborted) {
          setModalResults(found);

          if (!found.length) {
            setModalError("No locations found. Try another search.");
          }
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setModalError(
            error instanceof Error
              ? error.message
              : "Location search failed."
          );
        }
      } finally {
        if (modalSearchController.current === controller) {
          modalSearchController.current = null;
          modalSearchInFlight.current = null;
          setModalSearching(false);
        }
      }
    },
    [
      search,
      settings?.mapboxToken,
      modalOpen,
      modalLocation,
    ]
  );

  // --------------------------------------------------
  // MAIN SEARCH DEBOUNCE
  // --------------------------------------------------

  useEffect(() => {
    const value = query.trim();

    // Clear previous scheduled search.
    if (mainSearchTimeout.current) {
      clearTimeout(mainSearchTimeout.current);
      mainSearchTimeout.current = null;
    }

    // Abort previous request when the query changes.
    mainSearchController.current?.abort();
    mainSearchController.current = null;
    mainSearchInFlight.current = null;

    if (skipNextMainSearch.current) {
      skipNextMainSearch.current = false;
      setSearching(false);
      return;
    }

    if (
      !value ||
      value.length < 3 ||
      !settings?.mapboxToken ||
      destination?.name === value
    ) {
      setResults([]);
      setSearching(false);
      return;
    }

    // Show loading immediately, even during debounce.
    setSearching(true);
    setResults([]);

    mainSearchTimeout.current = setTimeout(() => {
      mainSearchTimeout.current = null;
      void runMainSearch(value);
    }, SEARCH_DEBOUNCE);

    return () => {
      if (mainSearchTimeout.current) {
        clearTimeout(mainSearchTimeout.current);
        mainSearchTimeout.current = null;
      }

      mainSearchController.current?.abort();

      mainSearchController.current = null;
      mainSearchInFlight.current = null;
    };
  }, [
    query,
    settings?.mapboxToken,
    destination,
    runMainSearch,
  ]);

  // --------------------------------------------------
  // MODAL SEARCH DEBOUNCE
  // --------------------------------------------------

  useEffect(() => {
    const value = modalQuery.trim();

    if (modalSearchTimeout.current) {
      clearTimeout(modalSearchTimeout.current);
      modalSearchTimeout.current = null;
    }

    modalSearchController.current?.abort();
    modalSearchController.current = null;
    modalSearchInFlight.current = null;

    if (
      !modalOpen ||
      modalLocation ||
      !value ||
      value.length < 3 ||
      !settings?.mapboxToken
    ) {
      setModalResults([]);
      setModalSearching(false);
      return;
    }

    setModalSearching(true);
    setModalResults([]);
    setModalError("");

    modalSearchTimeout.current = setTimeout(() => {
      modalSearchTimeout.current = null;
      void runModalSearch(value);
    }, SEARCH_DEBOUNCE);

    return () => {
      if (modalSearchTimeout.current) {
        clearTimeout(modalSearchTimeout.current);
        modalSearchTimeout.current = null;
      }

      modalSearchController.current?.abort();

      modalSearchController.current = null;
      modalSearchInFlight.current = null;
    };
  }, [
    modalQuery,
    modalOpen,
    modalLocation,
    settings?.mapboxToken,
    runModalSearch,
  ]);

  // --------------------------------------------------
  // CLEANUP SEARCH REQUESTS
  // --------------------------------------------------

  useEffect(() => {
    return () => {
      if (mainSearchTimeout.current) {
        clearTimeout(mainSearchTimeout.current);
      }

      if (modalSearchTimeout.current) {
        clearTimeout(modalSearchTimeout.current);
      }

      mainSearchController.current?.abort();
      modalSearchController.current?.abort();
    };
  }, []);

  // --------------------------------------------------
  // LOCATION SELECTION
  // --------------------------------------------------

  function chooseLocation(location: Location) {
    if (mainSearchTimeout.current) {
      clearTimeout(mainSearchTimeout.current);
      mainSearchTimeout.current = null;
    }

    mainSearchController.current?.abort();
    mainSearchController.current = null;
    mainSearchInFlight.current = null;

    setSearching(false);
    setResults([]);

    setDestination(location);
    setSelectedRoute(null);

    skipNextMainSearch.current = true;
    setQuery(location.name);
    setStatus(null);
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

  // --------------------------------------------------
  // MODAL
  // --------------------------------------------------

  function openPlaceModal(kind: DestinationKind, place?: Location) {
    if (modalSearchTimeout.current) {
      clearTimeout(modalSearchTimeout.current);
      modalSearchTimeout.current = null;
    }

    modalSearchController.current?.abort();
    modalSearchController.current = null;
    modalSearchInFlight.current = null;

    setModalKind(kind);
    setModalName(place?.name ?? "");
    setModalQuery(place?.name ?? "");
    setModalLocation(place ?? null);
    setModalResults([]);
    setModalSearching(false);
    setModalError("");
    setModalOpen(true);
  }

  function closePlaceModal() {
    if (modalSearchTimeout.current) {
      clearTimeout(modalSearchTimeout.current);
      modalSearchTimeout.current = null;
    }

    modalSearchController.current?.abort();
    modalSearchController.current = null;
    modalSearchInFlight.current = null;

    setModalSearching(false);
    setModalOpen(false);
  }

  // --------------------------------------------------
  // SAVE PLACE
  // --------------------------------------------------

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
      closePlaceModal();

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

  // --------------------------------------------------
  // REMOVE PLACE
  // --------------------------------------------------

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

  // --------------------------------------------------
  // SEND DESTINATION
  // --------------------------------------------------

  async function sendDestination() {
    if (!destination || sending || clearing) return;

    setSending(true);
    setStatus(null);

    try {
      const latestLocation = userLocationRef.current;
      const now = Date.now();

      if (
        !latestLocation ||
        now - latestLocation.timestamp > 15000 ||
        latestLocation.timestamp - now > 5000
      ) {
        throw new Error(
          "Waiting for a fresh GPS position. Make sure location access is enabled and try again."
        );
      }

      let routeForSending = selectedRoute;
      let waypoints = buildRouteWaypoints(routeForSending, latestLocation);

      // If the vehicle is no longer close to the displayed route, calculate
      // a new route from its current position rather than sending stale points.
      if (waypoints === null) {
        if (!settings?.mapboxToken) {
          throw new Error("Mapbox is not configured. Cannot refresh the route.");
        }

        const coordinates = [
          `${latestLocation.longitude},${latestLocation.latitude}`,
          `${destination.longitude},${destination.latitude}`,
        ].join(";");

        const params = new URLSearchParams({
          alternatives: "false",
          geometries: "geojson",
          overview: "full",
          access_token: settings.mapboxToken,
        });

        const routeResponse = await fetch(
          `https://api.mapbox.com/directions/v5/mapbox/driving/${coordinates}?${params.toString()}`
        );
        if (!routeResponse.ok) {
          throw new Error("Could not refresh the route from your current location.");
        }

        const routeData = await routeResponse.json();
        const freshRoute = routeData.routes?.[0];
        if (
          routeData.code !== "Ok" ||
          !freshRoute?.geometry?.coordinates?.length
        ) {
          throw new Error(routeData.message || "No refreshed driving route was found.");
        }

        routeForSending = {
          id: "fresh-route",
          index: 0,
          distance: freshRoute.distance,
          duration: freshRoute.duration,
          coordinates: freshRoute.geometry.coordinates,
          geometry: freshRoute.geometry,
        };
        waypoints = buildRouteWaypoints(routeForSending, latestLocation);
      }

      if (waypoints === null) {
        throw new Error("The refreshed route does not match your current position. Try again.");
      }

      const requestBody = {
        latitude: destination.latitude,
        longitude: destination.longitude,
        ...(waypoints.length > 0 ? { waypoints } : {}),
      };

      const credentialKey = getStoredCommaCredentialKey();
      if (!credentialKey) {
        throw new Error(
          "This browser cannot unlock your saved Comma JWT. Re-enter it in Settings."
        );
      }

      console.log("Sending navigation destination:", {
        latitude: requestBody.latitude,
        longitude: requestBody.longitude,
        selectedRouteId: routeForSending?.id ?? null,
        gpsAgeMs: now - latestLocation.timestamp,
        waypointCount: waypoints.length,
        waypoints,
      });

      const response = await fetch("/api/send-destination", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...requestBody, credentialKey }),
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

  // --------------------------------------------------
  // CLEAR DESTINATION
  // --------------------------------------------------

  async function clearDestination() {
    if (sending || clearing) return;

    setClearing(true);
    setStatus(null);

    try {
      const credentialKey = getStoredCommaCredentialKey();
      if (!credentialKey) {
        throw new Error(
          "This browser cannot unlock your saved Comma JWT. Re-enter it in Settings."
        );
      }

      const response = await fetch("/api/send-destination", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credentialKey }),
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

      setSelectedRoute(null);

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

  async function clearSearch() {
    setDestination(null);
    setQuery("");
    setResults([]);
    setSelectedRoute(null);
  }

  // --------------------------------------------------
  // DERIVED STATE
  // --------------------------------------------------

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

  // --------------------------------------------------
  // MAIN UI
  // --------------------------------------------------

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

          {/* MAIN SEARCH FORM */}

          <form
            className="mt-6 flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-1.5 transition focus-within:border-emerald-300 focus-within:ring-2 focus-within:ring-emerald-100"
            onSubmit={(event) => {
              event.preventDefault();

              const value = query.trim();

              if (
                !value ||
                value.length < 3 ||
                !settings?.mapboxToken
              ) {
                return;
              }

              // Enter during an active request must not duplicate it.
              if (mainSearchInFlight.current === value) {
                return;
              }

              // Enter bypasses the debounce.
              if (mainSearchTimeout.current) {
                clearTimeout(mainSearchTimeout.current);
                mainSearchTimeout.current = null;
              }

              void runMainSearch(value);
            }}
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

            {query && (
              <button
                className={`${iconBtn} hover:bg-red-50 hover:text-red-700`}
                type="button"
                onClick={() => clearSearch()}
                aria-label={`Clear Search`}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            )}

            <button
              className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
              type="submit"
              disabled={
                !query.trim() ||
                query.trim().length < 3 ||
                !settings?.mapboxToken
              }
            >
              {searching ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Searching
                </>
              ) : (
                "Search"
              )}
            </button>
          </form>

          {/* MAIN SEARCH LOADING INDICATOR */}

          {searching && (
            <div
              className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800"
              role="status"
              aria-live="polite"
            >
              <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-700" />

              <span>
                Finding addresses and nearby places...
              </span>
            </div>
          )}

          {/* MAIN SEARCH RESULTS */}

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

          {/* FREQUENT PLACES */}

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
            {/* HOME */}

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

            {/* WORK */}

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

            {/* SAVED PLACES */}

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

          {/* DESTINATION ACTIONS */}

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

                <h2 className="mt-3 line-clamp-2 text-base font-semibold leading-snug text-slate-800 flex justify-between">
                  <span>{destination.name}</span>
                  {selectedRoute && (
                    <span>
                      {(selectedRoute.distance / 1000).toFixed(1)} km
                    </span>
                  )}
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

        {/* MAP WORKSPACE */}

        <div className="relative h-[420px] min-h-[420px] w-full shrink-0 overflow-hidden bg-emerald-50 lg:col-span-2 lg:h-auto lg:min-h-[600px]">
          {settings?.mapboxToken ? (
            <NavigationMap
              token={settings.mapboxToken}
              destination={destination}
              userLocation={userLocation}
              onRouteSelect={setSelectedRoute}
            />
          ) : (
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

          {loading && (
            <div className="absolute right-4 top-4 z-20 flex items-center gap-2 rounded-full bg-white/90 px-3 py-2 text-xs text-slate-600">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-200 border-t-emerald-700" />
              Getting things ready…
            </div>
          )}
        </div>
      </section>

      {/* SAVE PLACE MODAL */}

      {modalOpen && (
        <div
          className="fixed inset-0 z-10 grid place-items-center bg-slate-950/80 p-5 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closePlaceModal();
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
              onClick={closePlaceModal}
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
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();

                    const value = modalQuery.trim();

                    if (
                      value.length < 3 ||
                      !settings?.mapboxToken ||
                      modalSearchInFlight.current === value
                    ) {
                      return;
                    }

                    // Enter bypasses the debounce.
                    if (modalSearchTimeout.current) {
                      clearTimeout(modalSearchTimeout.current);
                      modalSearchTimeout.current = null;
                    }

                    void runModalSearch(value);
                  }
                }}
                placeholder="Search an address or place"
                required
                className={`${fieldInput} min-w-0 flex-1`}
              />
            </div>

            {/* MODAL LOADING INDICATOR */}

            {modalSearching && (
              <div
                className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800"
                role="status"
                aria-live="polite"
              >
                <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-700" />

                <span>
                  Searching for locations...
                </span>
              </div>
            )}

            {/* SELECTED MODAL LOCATION */}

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

            {/* MODAL SEARCH RESULTS */}

            {modalResults.length > 0 && (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                {modalResults.map((result) => (
                  <button
                    className="flex w-full items-center gap-3 border-b border-slate-100 px-3 py-3 text-left text-sm leading-snug text-slate-700 last:border-0 hover:bg-slate-50 cursor-pointer"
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

                      if (modalSearchTimeout.current) {
                        clearTimeout(modalSearchTimeout.current);
                        modalSearchTimeout.current = null;
                      }

                      modalSearchController.current?.abort();
                      modalSearchController.current = null;
                      modalSearchInFlight.current = null;

                      setModalSearching(false);
                      setModalLocation(location);

                      setModalName(
                        (current) =>
                          current || result.place_name.split(",")[0]
                      );

                      setModalQuery(result.place_name);
                      setModalResults([]);
                      setModalError("");
                    }}
                  >
                    <FontAwesomeIcon
                      icon={faLocationCrosshairs}
                      className="h-4 w-4 shrink-0 text-emerald-800"
                    />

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

            {/* MODAL ACTIONS */}

            <div className="mt-6 flex gap-2 sm:justify-end">
              <button
                className={`${btnSecondary} flex-1 sm:flex-none`}
                type="button"
                onClick={closePlaceModal}
              >
                Cancel
              </button>

              <button
                className={`${btnPrimary} flex-1 sm:flex-none`}
                type="submit"
                disabled={
                  !modalLocation ||
                  !modalName.trim() ||
                  modalSaving
                }
              >
                {modalSaving ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Saving…
                  </>
                ) : (
                  "Save place"
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
