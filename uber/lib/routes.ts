type LatLng = { latitude: number; longitude: number };

type GeoapifyRoute = {
  features?: {
    geometry?: { type?: string; coordinates?: number[][][] | number[][] };
    properties?: { legs?: { time?: number; distance?: number }[] };
  }[];
};

export type LegStats = { seconds: number; meters: number };
export type RouteResult = { legs: LatLng[][]; stats: (LegStats | null)[] };

const apiKey = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY?.trim();

export const routesAvailable = !!apiKey;

/** Splits a Geoapify route into one line per leg (one leg between each pair of stops). */
export function routeLegs(payload: GeoapifyRoute): LatLng[][] {
  const geometry = payload.features?.[0]?.geometry;
  if (!geometry?.coordinates) return [];
  const lines =
    geometry.type === "LineString"
      ? [geometry.coordinates as number[][]]
      : (geometry.coordinates as number[][][]);
  return lines.map((line) =>
    line.flatMap(([longitude, latitude]) =>
      Number.isFinite(latitude) && Number.isFinite(longitude) ? [{ latitude, longitude }] : [],
    ),
  );
}

/** Lines plus the driving time and distance of each leg. */
export function parseRoute(payload: GeoapifyRoute): RouteResult {
  const legs = routeLegs(payload);
  const raw = payload.features?.[0]?.properties?.legs ?? [];
  const stats = legs.map((_, index) => {
    const seconds = Number(raw[index]?.time);
    const meters = Number(raw[index]?.distance);
    return Number.isFinite(seconds) && Number.isFinite(meters) ? { seconds, meters } : null;
  });
  return { legs, stats };
}

/** Driving route through the stops. Empty when routing isn't set up. */
export async function fetchRoute(stops: LatLng[], signal?: AbortSignal): Promise<RouteResult> {
  if (!apiKey || stops.length < 2) return { legs: [], stats: [] };
  const params = new URLSearchParams({
    waypoints: stops.map((stop) => `${stop.latitude},${stop.longitude}`).join("|"),
    mode: "drive",
    traffic: "approximated",
    format: "geojson",
    apiKey,
  });
  const response = await fetch(`https://api.geoapify.com/v1/routing?${params}`, { signal });
  if (!response.ok) throw new Error("Route request failed");
  return parseRoute((await response.json()) as GeoapifyRoute);
}

/** Driving route through the stops, as one line per leg. */
export async function fetchRouteLegs(stops: LatLng[], signal?: AbortSignal) {
  return (await fetchRoute(stops, signal)).legs;
}

/** "4 min · 1.2 km" for a leg. */
export function formatLeg(stats: LegStats) {
  const minutes = Math.max(1, Math.round(stats.seconds / 60));
  const distance =
    stats.meters < 1000
      ? `${Math.max(10, Math.round(stats.meters / 10) * 10)} m`
      : `${(stats.meters / 1000).toFixed(1)} km`;
  return `${minutes} min · ${distance}`;
}

/** Driving directions links: the navigation app's own scheme first, then a web link that always opens. */
export function navigationLinks(
  platform: string,
  target: LatLng,
  vehicle: "car" | "bike" | "keke" = "car",
) {
  const at = `${target.latitude},${target.longitude}`;
  const web = `https://www.google.com/maps/dir/?api=1&destination=${at}&travelmode=${
    vehicle === "bike" ? "two-wheeler" : "driving"
  }&dir_action=navigate`;
  if (platform === "android") {
    return {
      google: [`google.navigation:q=${at}&mode=${vehicle === "bike" ? "l" : "d"}`, web],
      fallback: `geo:${at}?q=${at}`,
    };
  }
  return {
    google: [`comgooglemaps://?daddr=${at}&directionsmode=driving`, web],
    apple: `maps://?daddr=${at}&dirflg=d`,
    waze: `waze://?ll=${at}&navigate=yes`,
    fallback: web,
  };
}
