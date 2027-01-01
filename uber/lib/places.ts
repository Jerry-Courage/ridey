import * as Location from "expo-location";

import { authenticatedFetchAPI } from "@/lib/fetch";
import {
  PINNED_TITLE,
  mergePlaces,
  placeFromExpoAddress,
  placeFromGeoapify,
  titleCase,
  type GeoapifyAddress,
} from "@/lib/place-label";
import { SERVICE_COUNTRY_CODE, inServiceArea } from "@/lib/service-area";
import { cleanStops } from "@/lib/stops";

import type { Place, Quote } from "@/lib/copilot";

type GeoapifyResult = {
  formatted?: string;
  lat?: number;
  lon?: number;
  name?: string;
  address_line1?: string;
  address_line2?: string;
};

const geoapifyApiKey = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY?.trim();

type GetToken = () => Promise<string | null>;

type Near = { latitude: number; longitude: number } | null | undefined;

const searchCache = new Map<string, Place[]>();
const areaKey = (near: Near, digits: number) =>
  near ? `${near.latitude.toFixed(digits)},${near.longitude.toFixed(digits)}` : "any";

async function geoapifyAutocomplete(
  text: string,
  near: Near,
  limit: number,
  signal?: AbortSignal,
): Promise<Place[]> {
  const params = new URLSearchParams({
    text,
    limit: String(limit),
    format: "json",
    lang: "en",
    apiKey: geoapifyApiKey!,
  });
  params.set("filter", `countrycode:${SERVICE_COUNTRY_CODE}`);
  if (near && inServiceArea(near))
    params.set("bias", `proximity:${near.longitude},${near.latitude}`);
  const response = await fetch(`https://api.geoapify.com/v1/geocode/autocomplete?${params}`, {
    signal,
  });
  if (!response.ok) throw new Error("Place search is unavailable right now.");
  const payload = (await response.json()) as { results?: GeoapifyResult[] };
  const seen = new Set<string>();
  return (payload.results ?? []).flatMap((result) => {
    if (typeof result.lat !== "number" || typeof result.lon !== "number") return [];
    if (!inServiceArea({ latitude: result.lat, longitude: result.lon })) return [];
    const address =
      result.formatted ?? [result.address_line1, result.address_line2].filter(Boolean).join(", ");
    if (!address || seen.has(address)) return [];
    seen.add(address);
    return [
      {
        latitude: result.lat,
        longitude: result.lon,
        address,
        title: result.address_line1 ?? result.name ?? address.split(",")[0],
        subtitle: result.address_line2,
      },
    ];
  });
}

/**
 * The phone's own geocoder (Google's on Android, Apple's on iOS) knows many
 * landmarks OpenStreetMap doesn't. It only returns coordinates, so the name is
 * the rider's own words and the area comes from a reverse lookup.
 */
async function deviceGeocode(text: string): Promise<Place[]> {
  const hits = await Location.geocodeAsync(text).catch(() => []);
  // The phone's geocoder searches worldwide; keep only hits inside Ghana.
  const nearby = hits.filter(inServiceArea).slice(0, 2);
  return Promise.all(
    nearby.map(async (hit) => {
      const coords = { latitude: hit.latitude, longitude: hit.longitude };
      const [address] = await Location.reverseGeocodeAsync(coords).catch(() => []);
      const area = placeFromExpoAddress(coords, address);
      const title = titleCase(text);
      const subtitle = area.title === PINNED_TITLE ? undefined : (area.address ?? undefined);
      return { ...coords, title, subtitle, address: [title, subtitle].filter(Boolean).join(", ") };
    }),
  );
}

/**
 * Google groups the typing and the final pick into one billed search when they
 * share a session token. A new one starts after each pick.
 */
let sessionToken = "";
function placesSession() {
  if (!sessionToken) {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    sessionToken = Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * 36)]).join("");
  }
  return sessionToken;
}

/** After Google search fails, skip it for this long and use the backup search. */
const GOOGLE_RETRY_MS = 10 * 60 * 1000;
let googleRetryAt = 0;

/** True when a search result still needs its coordinates looked up. */
export const needsResolving = (place: Place) =>
  !!place.placeId && !(Number.isFinite(place.latitude) && Number.isFinite(place.longitude));

async function googleAutocomplete(
  getToken: GetToken,
  text: string,
  near: Near,
  signal?: AbortSignal,
): Promise<Place[]> {
  const params = new URLSearchParams({ q: text, session: placesSession() });
  if (near && inServiceArea(near)) {
    params.set("lat", String(near.latitude));
    params.set("lng", String(near.longitude));
  }
  const result = await authenticatedFetchAPI(`/(api)/places/search?${params}`, getToken, {
    signal,
  });
  const rows = Array.isArray(result?.data) ? result.data : [];
  return rows.map(
    (row: { placeId: string; title: string; subtitle?: string; address: string }) => ({
      // Coordinates come from resolvePlace once the rider picks one.
      latitude: Number.NaN,
      longitude: Number.NaN,
      placeId: row.placeId,
      title: row.title,
      subtitle: row.subtitle,
      address: row.address,
    }),
  );
}

/**
 * Place search for the destination screen and Copilot: Google Places (Ghana
 * only, nearest first). Falls back to Geoapify and the phone's geocoder when
 * Google is unavailable. Results are cached per query and area.
 */
export async function searchPlaces(
  getToken: GetToken,
  text: string,
  near?: Near,
  limit = 4,
  signal?: AbortSignal,
): Promise<Place[]> {
  const query = text.trim();
  const key = `${query.toLowerCase()}|${areaKey(near, 2)}|${limit}`;
  const cached = searchCache.get(key);
  if (cached) return cached;

  let results: Place[] | null = null;
  if (Date.now() >= googleRetryAt) {
    try {
      results = (await googleAutocomplete(getToken, query, near, signal)).slice(0, limit);
    } catch (error) {
      if (signal?.aborted) throw error;
      // Google refused (e.g. billing not active): use the backup for a while
      // instead of waiting on a failing call with every keystroke.
      googleRetryAt = Date.now() + GOOGLE_RETRY_MS;
    }
  }
  if (!results) results = await fallbackSearch(query, near, limit, signal);
  if (searchCache.size > 200) searchCache.clear();
  searchCache.set(key, results);
  return results;
}

/** Geoapify, topped up from the phone's geocoder; used only when Google fails. */
async function fallbackSearch(query: string, near: Near, limit: number, signal?: AbortSignal) {
  let primary: Place[] = [];
  let failed = !geoapifyApiKey;
  if (geoapifyApiKey) {
    try {
      primary = await geoapifyAutocomplete(query, near, limit, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      failed = true;
    }
  }
  let results = primary;
  if (primary.length < 3 && query.length >= 4) {
    const extra = await deviceGeocode(query);
    if (signal?.aborted) throw new Error("Aborted");
    results = mergePlaces(primary, extra, limit);
  }
  if (failed && !results.length) throw new Error("Place search is unavailable right now.");
  return results;
}

/** Fills in the coordinates of a picked search result. Other places come back unchanged. */
export async function resolvePlace(getToken: GetToken, place: Place): Promise<Place> {
  if (!needsResolving(place)) return place;
  const params = new URLSearchParams({ id: place.placeId!, session: placesSession() });
  const result = await authenticatedFetchAPI(`/(api)/places/details?${params}`, getToken);
  sessionToken = "";
  const data = result?.data;
  const latitude = Number(data?.latitude);
  const longitude = Number(data?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
    throw new Error("We couldn't find that place on the map.");
  return {
    latitude,
    longitude,
    placeId: place.placeId,
    // Keep the name the rider tapped; Google's detail name can differ slightly.
    title: place.title ?? data.title,
    subtitle: place.subtitle ?? data.subtitle,
    address: place.address || data.address,
  };
}

/**
 * Readable name for a point, e.g. where the rider dropped the map pin.
 * Uses Geoapify when configured and the device geocoder otherwise; plus codes
 * are never returned as the name.
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<Place> {
  const coords = { latitude, longitude };
  if (geoapifyApiKey) {
    try {
      const params = new URLSearchParams({
        lat: String(latitude),
        lon: String(longitude),
        format: "json",
        lang: "en",
        apiKey: geoapifyApiKey,
      });
      const response = await fetch(`https://api.geoapify.com/v1/geocode/reverse?${params}`, {
        signal,
      });
      if (response.ok) {
        const payload = (await response.json()) as { results?: GeoapifyAddress[] };
        const first = payload.results?.[0];
        if (first) {
          const place = placeFromGeoapify(coords, first);
          if (place.title !== PINNED_TITLE) return place;
        }
      }
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  const [address] = await Location.reverseGeocodeAsync(coords).catch(() => []);
  if (signal?.aborted) throw new Error("Aborted");
  return placeFromExpoAddress(coords, address);
}

/** Device position, or null when the rider declines location access. */
export async function currentCoords() {
  let permission = await Location.getForegroundPermissionsAsync();
  if (permission.status !== "granted")
    permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") return null;
  const position =
    (await Location.getLastKnownPositionAsync()) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  return { latitude: position.coords.latitude, longitude: position.coords.longitude };
}

/** Current position as a pickup place. Returns null when the rider declines location access. */
export async function currentPlace(): Promise<Place | null> {
  const coords = await currentCoords();
  if (!coords) return null;
  return reverseGeocode(coords.latitude, coords.longitude);
}

export async function requestQuote(
  getToken: () => Promise<string | null>,
  pickup: Place,
  destination: Place,
  stops: Place[] = [],
): Promise<Quote> {
  const result = await authenticatedFetchAPI("/(api)/ride/quote", getToken, {
    method: "POST",
    body: JSON.stringify({
      origin: { latitude: pickup.latitude, longitude: pickup.longitude },
      destination: { latitude: destination.latitude, longitude: destination.longitude },
      originAddress: pickup.address,
      destinationAddress: destination.address,
      stops: stops.map((stop) => ({
        address: stop.address,
        latitude: stop.latitude,
        longitude: stop.longitude,
      })),
    }),
  });
  const data = result.data;
  const fares: Quote["fares"] = {};
  for (const type of ["car", "keke", "bike"] as const) {
    const value = Number(data.fares?.[type]);
    if (Number.isFinite(value) && value > 0) fares[type] = value;
  }
  return {
    id: String(data.id),
    fare: Number(data.fare_amount),
    currency: String(data.currency_code),
    distance: Number(data.distance_m),
    duration: Number(data.duration_seconds),
    fares,
    surge: data.surge && typeof data.surge === "object" ? data.surge : undefined,
    rush: data.rush === true,
    bookingFee: Number(data.booking_fee) || 0,
    stops: cleanStops(data.stops),
  };
}
