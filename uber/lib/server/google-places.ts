import { inServiceArea, SERVICE_COUNTRY_CODE } from "@/lib/service-area";

type LatLng = { latitude: number; longitude: number };

export type PlaceSuggestion = {
  placeId: string;
  title: string;
  subtitle?: string;
  address: string;
};

export type PlaceDetails = LatLng & {
  placeId: string;
  title: string;
  subtitle?: string;
  address: string;
};

const BASE = "https://places.googleapis.com/v1";

const key = () => process.env.GOOGLE_PLACES_API_KEY?.trim();

export const googlePlacesConfigured = () => !!key();

/** Session tokens group the typing and the final pick into one billed search. */
export const validSessionToken = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(value);

export const validPlaceId = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{10,400}$/.test(value);

type AutocompletePayload = {
  suggestions?: {
    placePrediction?: {
      placeId?: string;
      text?: { text?: string };
      structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
    };
  }[];
};

export function parseAutocomplete(payload: AutocompletePayload, limit = 7): PlaceSuggestion[] {
  const out: PlaceSuggestion[] = [];
  for (const suggestion of payload.suggestions ?? []) {
    const prediction = suggestion.placePrediction;
    const placeId = prediction?.placeId;
    const address = prediction?.text?.text?.trim();
    if (!placeId || !address) continue;
    const title = prediction?.structuredFormat?.mainText?.text?.trim() || address.split(",")[0];
    const subtitle = prediction?.structuredFormat?.secondaryText?.text?.trim() || undefined;
    out.push({ placeId, title, subtitle, address });
    if (out.length >= limit) break;
  }
  return out;
}

type DetailsPayload = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  shortFormattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
};

export function parseDetails(payload: DetailsPayload): PlaceDetails | null {
  const latitude = Number(payload.location?.latitude);
  const longitude = Number(payload.location?.longitude);
  if (!payload.id || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const title = payload.displayName?.text?.trim() || payload.formattedAddress?.split(",")[0] || "";
  const area = (payload.shortFormattedAddress ?? payload.formattedAddress ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && part.toLowerCase() !== title.toLowerCase())
    .slice(0, 2)
    .join(", ");
  return {
    placeId: payload.id,
    latitude,
    longitude,
    title,
    subtitle: area || undefined,
    address: [title, area].filter(Boolean).join(", "),
  };
}

/** Google place suggestions in Ghana, nearest to `near` first. */
export async function autocomplete(input: string, near: LatLng | null, sessionToken?: string) {
  const apiKey = key();
  if (!apiKey) throw new Error("PLACES_NOT_CONFIGURED");
  const body: Record<string, unknown> = {
    input,
    includedRegionCodes: [SERVICE_COUNTRY_CODE],
    regionCode: SERVICE_COUNTRY_CODE,
    languageCode: "en",
  };
  if (sessionToken) body.sessionToken = sessionToken;
  if (near && inServiceArea(near)) {
    body.locationBias = { circle: { center: near, radius: 30_000 } };
    body.origin = near;
  }
  const response = await fetch(`${BASE}/places:autocomplete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`PLACES_HTTP_${response.status}`);
  return parseAutocomplete((await response.json()) as AutocompletePayload);
}

/** Coordinates and a readable name for a picked suggestion. */
export async function placeDetails(placeId: string, sessionToken?: string) {
  const apiKey = key();
  if (!apiKey) throw new Error("PLACES_NOT_CONFIGURED");
  const params = new URLSearchParams({ languageCode: "en", regionCode: SERVICE_COUNTRY_CODE });
  if (sessionToken) params.set("sessionToken", sessionToken);
  const response = await fetch(`${BASE}/places/${encodeURIComponent(placeId)}?${params}`, {
    headers: {
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "id,displayName,formattedAddress,shortFormattedAddress,location",
    },
  });
  if (!response.ok) throw new Error(`PLACES_HTTP_${response.status}`);
  return parseDetails((await response.json()) as DetailsPayload);
}

type NearbyPayload = {
  places?: {
    displayName?: { text?: string };
    location?: { latitude?: number; longitude?: number };
    primaryTypeDisplayName?: { text?: string };
  }[];
};

export type Landmark = LatLng & { name: string; kind?: string };

/** Easy-to-spot places a driver can find: filling stations, shops, banks, churches, schools. */
const LANDMARK_TYPES = [
  "gas_station",
  "supermarket",
  "shopping_mall",
  "convenience_store",
  "pharmacy",
  "bank",
  "atm",
  "restaurant",
  "fast_food_restaurant",
  "cafe",
  "hotel",
  "school",
  "university",
  "church",
  "mosque",
  "hospital",
  "bus_station",
  "transit_station",
];

export function parseNearby(payload: NearbyPayload): Landmark[] {
  return (payload.places ?? []).flatMap((place) => {
    const name = place.displayName?.text?.trim();
    const latitude = Number(place.location?.latitude);
    const longitude = Number(place.location?.longitude);
    if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
    const kind = place.primaryTypeDisplayName?.text?.trim();
    return [{ name: name.slice(0, 80), latitude, longitude, ...(kind ? { kind } : {}) }];
  });
}

/** Named landmarks within `radius` metres, nearest first. */
export async function nearbyLandmarks(near: LatLng, radius = 150) {
  const apiKey = key();
  if (!apiKey) throw new Error("PLACES_NOT_CONFIGURED");
  const response = await fetch(`${BASE}/places:searchNearby`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "places.displayName,places.location,places.primaryTypeDisplayName",
    },
    body: JSON.stringify({
      includedTypes: LANDMARK_TYPES,
      maxResultCount: 5,
      rankPreference: "DISTANCE",
      languageCode: "en",
      regionCode: SERVICE_COUNTRY_CODE,
      locationRestriction: { circle: { center: near, radius } },
    }),
  });
  if (!response.ok) throw new Error(`PLACES_HTTP_${response.status}`);
  return parseNearby((await response.json()) as NearbyPayload);
}
