
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";

export type NavigationPoint = {
  latitude: number;
  longitude: number;
};

export type NavigationDestination = NavigationPoint & {
  name: string;
  address?: string | null;
};

export type PlannedRoute = {
  id: string;
  index: number;
  distance: number;
  duration: number;
  coordinates: [number, number][];
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
};

type DirectionsResponse = {
  code: string;
  message?: string;
  routes?: {
    distance: number;
    duration: number;
    geometry: {
      type: "LineString";
      coordinates: [number, number][];
    };
  }[];
};

type NavigationMapProps = {
  token: string;
  destination: NavigationDestination | null;
  userLocation: NavigationPoint | null;
  onRouteSelect?: (route: PlannedRoute | null) => void;
};

const ROUTE_SOURCE_ID = "navigation-routes";
const ROUTE_CASING_ID = "routes-casing";
const ROUTE_LINE_ID = "routes-line";

function fitRoute(
  instance: mapboxgl.Map,
  route: PlannedRoute
) {
  if (!route.coordinates.length) return;

  const bounds = new mapboxgl.LngLatBounds();

  route.coordinates.forEach((coordinate) => {
    bounds.extend(coordinate);
  });

  if (bounds.isEmpty()) return;

  instance.fitBounds(bounds, {
    padding: {
      top: 90,
      bottom: 100,
      left: 70,
      right: 70,
    },
    maxZoom: 15,
    duration: 700,
  });
}

function fitAllRoutes(
  instance: mapboxgl.Map,
  routes: PlannedRoute[]
) {
  const bounds = new mapboxgl.LngLatBounds();

  routes.forEach((route) => {
    route.coordinates.forEach((coordinate) => {
      bounds.extend(coordinate);
    });
  });

  if (bounds.isEmpty()) return;

  instance.fitBounds(bounds, {
    padding: {
      top: 90,
      bottom: 190,
      left: 70,
      right: 70,
    },
    maxZoom: 14,
    duration: 700,
  });
}

export function NavigationMap({
  token,
  destination,
  userLocation,
  onRouteSelect,
}: NavigationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);

  const destinationMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const userMarkerRef = useRef<mapboxgl.Marker | null>(null);

  const onRouteSelectRef = useRef(onRouteSelect);
  const routesRef = useRef<PlannedRoute[]>([]);

  const hasFittedRoutesRef = useRef(false);

  const [mapLoaded, setMapLoaded] = useState(false);
  const [routes, setRoutes] = useState<PlannedRoute[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(
    null
  );
  const [planning, setPlanning] = useState(false);
  const [routeError, setRouteError] = useState("");

  const selectedRoute =
    routes.find((route) => route.id === selectedRouteId) ?? null;

  // --------------------------------------------------
  // CALLBACK REFERENCE
  // --------------------------------------------------

  useEffect(() => {
    onRouteSelectRef.current = onRouteSelect;
  }, [onRouteSelect]);

  // --------------------------------------------------
  // MAP INITIALIZATION
  // --------------------------------------------------

  useEffect(() => {
    if (!containerRef.current || mapRef.current || !token) {
      return;
    }

    setMapLoaded(false);

    mapboxgl.accessToken = token;

    const instance = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [-63.1311, 46.2382],
      zoom: 11,
      attributionControl: true,
    });

    mapRef.current = instance;

    instance.addControl(
      new mapboxgl.NavigationControl(),
      "top-right"
    );

    instance.once("load", () => {
      setMapLoaded(true);
      instance.resize();
    });

    // --------------------------------------------------
    // MAP ROUTE INTERACTION
    // --------------------------------------------------

    // Use general map events because the route layer does not
    // exist until the Directions API has returned its results.

    instance.on("click", (event) => {
      if (!instance.getLayer(ROUTE_LINE_ID)) return;

      const features = instance.queryRenderedFeatures(event.point, {
        layers: [ROUTE_LINE_ID],
      });

      const feature = features[0] as unknown as
        | { properties?: { routeIndex?: unknown } }
        | undefined;
      const rawRouteIndex = feature?.properties?.routeIndex;
      const routeIndex = Number(rawRouteIndex);

      if (!Number.isInteger(routeIndex)) return;

      const route = routesRef.current.find(
        (item) => item.index === routeIndex
      );

      if (!route) return;

      setSelectedRouteId(route.id);
      onRouteSelectRef.current?.(route);

      fitRoute(instance, route);
    });

    // Change cursor when hovering over a route.
    instance.on("mousemove", (event) => {
      if (!instance.getLayer(ROUTE_LINE_ID)) {
        instance.getCanvas().style.cursor = "";
        return;
      }

      const features = instance.queryRenderedFeatures(event.point, {
        layers: [ROUTE_LINE_ID],
      });

      instance.getCanvas().style.cursor = features.length
        ? "pointer"
        : "";
    });

    const resizeObserver = new ResizeObserver(() => {
      instance.resize();
    });

    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();

      destinationMarkerRef.current?.remove();
      userMarkerRef.current?.remove();

      instance.remove();

      mapRef.current = null;
      destinationMarkerRef.current = null;
      userMarkerRef.current = null;

      routesRef.current = [];
      hasFittedRoutesRef.current = false;
    };
  }, [token]);

  // --------------------------------------------------
  // USER LOCATION MARKER
  // --------------------------------------------------

  useEffect(() => {
    const instance = mapRef.current;

    if (!instance || !mapLoaded) return;

    userMarkerRef.current?.remove();
    userMarkerRef.current = null;

    if (!userLocation) return;

    const element = document.createElement("div");

    element.className = "navigation-user-marker";

    const dot = document.createElement("div");

    Object.assign(dot.style, {
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      background: "#2563eb",
      border: "3px solid white",
      boxShadow: "0 0 0 5px rgba(37,99,235,0.2)",
    });

    element.appendChild(dot);

    userMarkerRef.current = new mapboxgl.Marker({
      element,
      anchor: "center",
    })
      .setLngLat([
        userLocation.longitude,
        userLocation.latitude,
      ])
      .addTo(instance);

    // Center on the user's location when there is no destination.
    if (!destination) {
      instance.flyTo({
        center: [
          userLocation.longitude,
          userLocation.latitude,
        ],
        zoom: 13,
        essential: true,
      });
    }
  }, [mapLoaded, userLocation, destination]);

  // --------------------------------------------------
  // DESTINATION MARKER
  // --------------------------------------------------

  useEffect(() => {
    const instance = mapRef.current;

    if (!instance || !mapLoaded) return;

    destinationMarkerRef.current?.remove();
    destinationMarkerRef.current = null;

    if (!destination) return;

    destinationMarkerRef.current = new mapboxgl.Marker({
      color: "#e25b42",
    })
      .setLngLat([
        destination.longitude,
        destination.latitude,
      ])
      .setPopup(
        new mapboxgl.Popup({ offset: 25 }).setText(destination.name)
      )
      .addTo(instance);

    instance.flyTo({
      center: [
        destination.longitude,
        destination.latitude,
      ],
      zoom: 13,
      essential: true,
    });
  }, [mapLoaded, destination]);

  // --------------------------------------------------
  // ROUTE PLANNING
  // --------------------------------------------------

  useEffect(() => {
    if (!destination || !userLocation || !token) {
      setRoutes([]);
      routesRef.current = [];

      setSelectedRouteId(null);
      setPlanning(false);
      setRouteError("");

      hasFittedRoutesRef.current = false;

      onRouteSelectRef.current?.(null);

      return;
    }

    const controller = new AbortController();

    async function planRoutes() {
      setPlanning(true);
      setRouteError("");

      setRoutes([]);
      routesRef.current = [];

      setSelectedRouteId(null);

      hasFittedRoutesRef.current = false;

      onRouteSelectRef.current?.(null);

      try {
        const coordinates = [
          `${userLocation?.longitude},${userLocation?.latitude}`,
          `${destination?.longitude},${destination?.latitude}`,
        ].join(";");

        const params = new URLSearchParams({
          alternatives: "true",
          geometries: "geojson",
          overview: "full",
          steps: "true",
          access_token: token,
        });

        const response = await fetch(
          `https://api.mapbox.com/directions/v5/mapbox/driving/${coordinates}?${params.toString()}`,
          {
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Could not calculate routes.");
        }

        const data = (await response.json()) as DirectionsResponse;

        if (data.code !== "Ok" || !data.routes?.length) {
          throw new Error(
            data.message || "No driving routes were found."
          );
        }

        const plannedRoutes: PlannedRoute[] = data.routes
          .filter(
            (route) =>
              route.geometry?.coordinates?.length > 0
          )
          .map((route, index) => ({
            id: `route-${index}`,
            index,
            distance: route.distance,
            duration: route.duration,
            coordinates: route.geometry.coordinates,
            geometry: route.geometry,
          }));

        if (controller.signal.aborted) return;

        if (!plannedRoutes.length) {
          throw new Error("No valid route geometries were returned.");
        }

        routesRef.current = plannedRoutes;

        setRoutes(plannedRoutes);

        // Automatically select the fastest route.
        const fastest = plannedRoutes.reduce((best, current) =>
          current.duration < best.duration ? current : best
        );

        setSelectedRouteId(fastest.id);
        onRouteSelectRef.current?.(fastest);
      } catch (error) {
        if (!controller.signal.aborted) {
          setRouteError(
            error instanceof Error
              ? error.message
              : "Route planning failed."
          );

          setRoutes([]);
          routesRef.current = [];

          setSelectedRouteId(null);
          onRouteSelectRef.current?.(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setPlanning(false);
        }
      }
    }

    void planRoutes();

    return () => {
      controller.abort();
    };
  }, [destination, Boolean(userLocation), token]);

  // --------------------------------------------------
  // SELECT ROUTE
  // --------------------------------------------------

  const selectRoute = useCallback(
    (route: PlannedRoute) => {
      setSelectedRouteId(route.id);

      onRouteSelectRef.current?.(route);

      const instance = mapRef.current;

      if (!instance) return;

      fitRoute(instance, route);
    },
    []
  );

  // --------------------------------------------------
  // ROUTE RENDERING
  // --------------------------------------------------

  useEffect(() => {
    const instance = mapRef.current;

    if (!instance || !mapLoaded || !instance.isStyleLoaded()) {
      return;
    }

    const features = {
      type: "FeatureCollection" as const,
      features: routes.map((route) => ({
        type: "Feature" as const,
        properties: {
          routeIndex: route.index,
          selected: route.id === selectedRouteId,
        },
        geometry: route.geometry,
      })),
    };

    const existingSource = instance.getSource(
      ROUTE_SOURCE_ID
    ) as mapboxgl.GeoJSONSource | undefined;

    if (existingSource) {
      existingSource.setData(features);
    } else {
      instance.addSource(ROUTE_SOURCE_ID, {
        type: "geojson",
        data: features,
      });
    }

    // Add casing layer if it does not exist.
    if (!instance.getLayer(ROUTE_CASING_ID)) {
      instance.addLayer({
        id: ROUTE_CASING_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#ffffff",
          "line-width": [
            "case",
            ["get", "selected"],
            11,
            8,
          ],
          "line-opacity": 0.9,
        },
      });
    }

    // Add main route layer if it does not exist.
    if (!instance.getLayer(ROUTE_LINE_ID)) {
      instance.addLayer({
        id: ROUTE_LINE_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": [
            "case",
            ["get", "selected"],
            "#059669",
            "#94a3b8",
          ],
          "line-width": [
            "case",
            ["get", "selected"],
            7,
            5,
          ],
          "line-opacity": [
            "case",
            ["get", "selected"],
            1,
            0.8,
          ],
        },
      });
    }

    // Keep route lines above other map layers.
    if (instance.getLayer(ROUTE_CASING_ID)) {
      instance.moveLayer(ROUTE_CASING_ID);
    }

    if (instance.getLayer(ROUTE_LINE_ID)) {
      instance.moveLayer(ROUTE_LINE_ID);
    }

    // Fit all alternatives once when they first arrive.
    // This must not depend on selectedRouteId because the fastest
    // route is already selected automatically.
    if (routes.length > 0 && !hasFittedRoutesRef.current) {
      hasFittedRoutesRef.current = true;

      fitAllRoutes(instance, routes);
    }
  }, [mapLoaded, routes, selectedRouteId]);

  // --------------------------------------------------
  // HELPERS
  // --------------------------------------------------

  function formatDistance(meters: number) {
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(1)} km`;
    }

    return `${Math.round(meters)} m`;
  }

  function formatDuration(seconds: number) {
    const minutes = Math.round(seconds / 60);

    if (minutes < 60) {
      return `${minutes} min`;
    }

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return remainingMinutes
      ? `${hours} hr ${remainingMinutes} min`
      : `${hours} hr`;
  }

  function formatArrival(seconds: number) {
    const arrival = new Date(Date.now() + seconds * 1000);

    return arrival.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="relative h-full min-h-[400px] w-full overflow-hidden bg-emerald-50">
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full"
      />

      {/* MAP LABEL */}

      <div className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-semibold tracking-wider text-slate-600 shadow-md">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        MAP VIEW
      </div>

      {/* ROUTE PLANNING STATUS */}

      {planning && (
        <div className="absolute left-1/2 top-4 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-4 py-2 text-xs font-medium text-slate-600 shadow-md">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-200 border-t-emerald-700" />
          Finding the best routes...
        </div>
      )}

      {/* ROUTE ERROR */}

      {routeError && destination && (
        <div className="absolute left-4 right-4 top-16 z-10 rounded-xl border border-amber-200 bg-white/95 p-3 text-sm text-amber-800 shadow-md">
          {routeError}
        </div>
      )}

      {/* ROUTE SELECTOR */}

      {routes.length > 0 && (
        <div className="absolute bottom-4 left-4 right-4 z-10">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="rounded-lg bg-white/95 px-3 py-2 text-xs font-semibold tracking-wider text-slate-600 shadow-md">
              {routes.length} ROUTE{routes.length > 1 ? "S" : ""} FOUND
            </span>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {routes.map((route) => {
              const selected = route.id === selectedRouteId;
              const fastest =
                route.duration === Math.min(...routes.map((item) => item.duration));

              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => selectRoute(route)}
                  aria-pressed={selected}
                  className={`min-w-[125px] flex-1 rounded-lg border px-3 py-2 text-left transition ${
                    selected
                      ? "border-emerald-600 bg-emerald-800 text-white shadow-md"
                      : "border-slate-200 bg-white/95 text-slate-700 hover:border-emerald-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold">
                      Route {route.index + 1}
                    </span>

                    {fastest && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          selected
                            ? "bg-emerald-700 text-emerald-100"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        FASTEST
                      </span>
                    )}
                  </div>

                  <div className="mt-1 text-lg font-bold leading-tight">
                    {formatDuration(route.duration)}
                  </div>

                  <div
                    className={`mt-1 flex items-center justify-between gap-2 text-[10px] ${
                      selected ? "text-emerald-100" : "text-slate-500"
                    }`}
                  >
                    <span>{formatDistance(route.distance)}</span>
                    <span>{formatArrival(route.duration)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* NO DESTINATION */}

      {!destination && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-xl border border-slate-200 bg-white/90 px-5 py-3 text-sm font-medium text-slate-500 shadow-lg">
            Search for a destination to plan your route
          </div>
        </div>
      )}

      {/* WAITING FOR ORIGIN */}

      {destination && !userLocation && !planning && (
        <div className="absolute bottom-4 left-4 z-10 rounded-xl border border-amber-200 bg-white/95 px-4 py-3 text-sm text-amber-800 shadow-lg">
          Waiting for your current location to plan routes.
        </div>
      )}
    </div>
  );
}
