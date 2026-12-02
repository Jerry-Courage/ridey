import type { Ride, RideIntent } from "@/types/type";

export type VehicleType = "car" | "bike" | "keke";

export type Place = {
  latitude: number;
  longitude: number;
  address: string;
  /** Short first line for lists, e.g. "Kotoka International Airport". */
  title?: string;
  /** Second line for lists, e.g. "Airport Road, Accra". */
  subtitle?: string;
};

export type Quote = {
  id: string;
  fare: number;
  currency: string;
  distance: number;
  duration: number;
};

export type CopilotMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; kind: "text"; text: string; tone?: "danger" }
  | { id: string; role: "assistant"; kind: "plan"; intent: RideIntent; vehicle: VehicleType }
  | {
      id: string;
      role: "assistant";
      kind: "places";
      purpose: "destination" | "pickup";
      query: string;
      places: Place[];
      selected?: number;
    }
  | { id: string; role: "assistant"; kind: "needsPickup"; resolved?: boolean }
  | {
      id: string;
      role: "assistant";
      kind: "quote";
      pickup: Place;
      destination: Place;
      quote: Quote;
      vehicle: VehicleType;
      preferences: string[];
    };

export type CopilotSuggestion = { label: string; prompt: string };

export const STARTER_PROMPTS: CopilotSuggestion[] = [
  { label: "Airport with bags", prompt: "Take me to the airport, I have 2 bags" },
  { label: "Quiet ride", prompt: "A quiet ride to the mall, no music please" },
  { label: "Quick bike", prompt: "Quick bike ride to the city centre" },
  { label: "Pet friendly", prompt: "Pet friendly ride to the vet, I have my dog" },
];

/**
 * Follow-up messages refine the current plan ("make it quiet") instead of
 * starting over, so places and timing carry over unless the new message sets them.
 */
export function mergeIntent(previous: RideIntent | null, next: RideIntent): RideIntent {
  if (!previous) return next;
  const merged: RideIntent = {
    ...next,
    pickup: next.pickup ?? previous.pickup,
    destination: next.destination ?? previous.destination,
    arriveBy: next.arriveBy ?? previous.arriveBy,
    bags: next.bags || previous.bags,
  };
  merged.luggageAssist = merged.bags > 0 || next.luggageAssist;
  return merged;
}

const PREFERENCE_WORDS =
  /\b(?:quiet|music|silent|bags?|suitcases?|luggage|pets?|dog|cat|cool|cold|warm|hot|arrive|cheap|cheapest|premium|bike|okada|keke|car|taxi|make it|change|switch|instead|please|thanks?|thank you|hi|hello|hey)\b/i;

/**
 * A short reply to "Where would you like to go?" is usually just a place name,
 * e.g. "Accra Mall". The intent parser needs "to …" to spot it, so treat the
 * whole reply as the destination when it doesn't read like a preference.
 */
export function looksLikePlace(text: string) {
  const value = text.trim();
  if (value.length < 3 || value.length > 80) return false;
  if (/[?]$/.test(value) || /\d+\s*(?:am|pm)\b/i.test(value)) return false;
  if (value.split(/\s+/).length > 8) return false;
  return !PREFERENCE_WORDS.test(value);
}

/** Picks the vehicle the rider asked for, or the one that fits their luggage. */
export function detectVehicle(
  text: string,
  intent: RideIntent,
  previous?: VehicleType,
): VehicleType {
  if (/\b(?:okada|motor ?bikes?|motorcycles?|bikes?)\b/i.test(text)) return "bike";
  if (/\b(?:keke|tricycles?|tuk[- ]?tuks?|pragya|aboboyaa)\b/i.test(text)) return "keke";
  if (/\b(?:car|taxi|sedan)\b/i.test(text)) return "car";
  if (intent.bags > 1 || intent.petFriendly) return "car";
  return previous ?? "car";
}

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  car: "Car",
  bike: "Bike",
  keke: "Keke",
};

/** Human-readable chips for what the rider asked for. */
export function preferenceChips(intent: RideIntent): string[] {
  return [
    intent.arriveBy ? `Arrive by ${intent.arriveBy}` : null,
    intent.bags > 0 ? `${intent.bags} ${intent.bags === 1 ? "bag" : "bags"}` : null,
    intent.quiet ? "Quiet ride" : null,
    intent.petFriendly ? "Pet friendly" : null,
    intent.temperature === "cool"
      ? "Cool cabin"
      : intent.temperature === "warm"
        ? "Warm cabin"
        : null,
  ].filter((chip): chip is string => !!chip);
}

export function askForDestination(intent: RideIntent | null) {
  const chips = intent ? preferenceChips(intent) : [];
  return chips.length
    ? `Got it: ${chips.join(", ").toLowerCase()}. Where would you like to go?`
    : "Where would you like to go? Name a place, an address or a landmark.";
}

export function placesPrompt(purpose: "destination" | "pickup", query: string, count: number) {
  if (purpose === "pickup")
    return count === 1
      ? `Is this where I should pick you up?`
      : `Where exactly should I pick you up?`;
  return count === 1
    ? `Is this the "${query}" you mean?`
    : `I found a few places for "${query}". Which one?`;
}

export function noPlacesFound(query: string) {
  return `I couldn't find "${query}". Try the full name, a nearby landmark or the street address.`;
}

export function greeting(firstName?: string | null, hour = new Date().getHours()) {
  const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  return `Good ${part}${firstName ? `, ${firstName}` : ""}`;
}

/** Most recent distinct destinations from ride history, newest first. */
export function recentPlaces(rides: Ride[] | null | undefined, limit = 3): Place[] {
  if (!Array.isArray(rides)) return [];
  const seen = new Set<string>();
  const places: Place[] = [];
  for (const ride of rides) {
    const address = ride.destination_address?.trim();
    const latitude = Number(ride.destination_latitude);
    const longitude = Number(ride.destination_longitude);
    if (!address || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    const key = address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const [title, ...rest] = address.split(",");
    places.push({
      latitude,
      longitude,
      address,
      title: title.trim(),
      subtitle: rest.join(",").trim() || undefined,
    });
    if (places.length >= limit) break;
  }
  return places;
}

export function formatMoney(amount: number, currency: string) {
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function formatDistance(meters: number) {
  if (!Number.isFinite(meters) || meters <= 0) return "—";
  return meters < 1000
    ? `${Math.round(meters)} m`
    : `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)} km`;
}

/** Route params the existing confirm-ride screen expects. */
export function confirmRideParams(quote: Quote, vehicle: VehicleType) {
  return {
    quoteId: quote.id,
    fare: String(quote.fare),
    currency: quote.currency,
    distance: String(quote.distance),
    duration: String(quote.duration),
    vehicle,
  };
}

export function shortPlace(address: string) {
  return address.split(",")[0]?.trim() || address;
}
