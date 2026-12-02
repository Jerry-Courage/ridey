import * as Location from "expo-location";

import { authenticatedFetchAPI } from "@/lib/fetch";
import {
  PINNED_TITLE,
  placeFromExpoAddress,
  placeFromGeoapify,
  type GeoapifyAddress,
} from "@/lib/place-label";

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

export const placeSearchAvailable = !!geoapifyApiKey;

/** Place search for the Copilot, biased towards the rider's position when known. */
export async function searchPlaces(
  text: string,
  near?: { latitude: number; longitude: number } | null,
  limit = 4,
): Promise<Place[]> {
  if (!geoapifyApiKey) throw new Error("Place search isn't set up in this build.");
  const params = new URLSearchParams({
    text: text.trim(),
    limit: String(limit),
    format: "json",
    lang: "en",
    apiKey: geoapifyApiKey,
  });
  if (near) params.set("bias", `proximity:${near.longitude},${near.latitude}`);
  const response = await fetch(`https://api.geoapify.com/v1/geocode/autocomplete?${params}`);
  if (!response.ok) throw new Error("Place search is unavailable right now.");
  const payload = (await response.json()) as { results?: GeoapifyResult[] };
  const seen = new Set<string>();
  return (payload.results ?? []).flatMap((result) => {
    if (typeof result.lat !== "number" || typeof result.lon !== "number") return [];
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
): Promise<Quote> {
  const result = await authenticatedFetchAPI("/(api)/ride/quote", getToken, {
    method: "POST",
    body: JSON.stringify({
      origin: { latitude: pickup.latitude, longitude: pickup.longitude },
      destination: { latitude: destination.latitude, longitude: destination.longitude },
      originAddress: pickup.address,
      destinationAddress: destination.address,
    }),
  });
  return {
    id: String(result.data.id),
    fare: Number(result.data.fare_amount),
    currency: String(result.data.currency_code),
    distance: Number(result.data.distance_m),
    duration: Number(result.data.duration_seconds),
  };
}
