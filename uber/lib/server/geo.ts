import { routeWaypoints, type Stop } from "@/lib/stops";

const geoapifyKey = () => process.env.GEOAPIFY_API_KEY ?? process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY;

export async function getGeoapifyQuote(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
  /** Extra stops on the way, in order. */
  stops: Stop[] = [],
) {
  const key = geoapifyKey();
  if (!key) throw new Error("GEOAPIFY_API_KEY is not configured on the server.");
  const params = new URLSearchParams({
    waypoints: routeWaypoints(origin, stops, destination),
    mode: "drive",
    // Typical traffic for the road type instead of empty roads, so trip times
    // (and the per-minute part of the fare) match what riders actually see.
    traffic: "approximated",
    format: "json",
    apiKey: key,
  });
  const response = await fetch(`https://api.geoapify.com/v1/routing?${params.toString()}`);
  if (!response.ok) throw new Error("ROUTING_UNAVAILABLE");
  const payload = (await response.json()) as {
    results?: { distance?: number; time?: number }[];
    features?: { properties?: { distance?: number; time?: number } }[];
  };
  const route = payload.results?.[0] ?? payload.features?.[0]?.properties;
  const distanceMeters = Number(route?.distance);
  const durationSeconds = Number(route?.time);
  if (
    !Number.isFinite(distanceMeters) ||
    distanceMeters <= 0 ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    throw new Error("ROUTE_NOT_FOUND");
  }
  return { distanceMeters: Math.ceil(distanceMeters), durationSeconds: Math.ceil(durationSeconds) };
}

export async function getCountryCodeAt(latitude: number, longitude: number) {
  const key = geoapifyKey();
  if (!key) throw new Error("GEOAPIFY_API_KEY is not configured on the server.");
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    format: "json",
    apiKey: key,
  });
  const response = await fetch(`https://api.geoapify.com/v1/geocode/reverse?${params.toString()}`);
  if (!response.ok) throw new Error("GEOCODING_UNAVAILABLE");
  const payload = (await response.json()) as { results?: { country_code?: string }[] };
  const countryCode = payload.results?.[0]?.country_code?.toUpperCase();
  if (!countryCode || !/^[A-Z]{2}$/.test(countryCode)) throw new Error("COUNTRY_NOT_FOUND");
  return countryCode;
}
