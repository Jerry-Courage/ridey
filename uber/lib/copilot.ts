import { vehicleFromText } from "@/lib/ride-intent";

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
  /** Google place id for search results whose coordinates aren't looked up yet. */
  placeId?: string;
};

export type Quote = {
  id: string;
  /** Car price; kept for quotes made before per-vehicle pricing. */
  fare: number;
  currency: string;
  distance: number;
  duration: number;
  /** Price for each vehicle class, booking fee included. */
  fares?: Partial<Record<VehicleType, number>>;
  /** Busy-time multiplier per vehicle class (1 = normal). */
  surge?: Partial<Record<VehicleType, number>>;
  /** Weekday peak-hour pricing is on. */
  rush?: boolean;
  bookingFee?: number;
};

/** What the rider pays for this vehicle class. */
export function fareFor(quote: Quote, vehicle: VehicleType) {
  const fare = quote.fares?.[vehicle];
  return typeof fare === "number" && Number.isFinite(fare) ? fare : quote.fare;
}

/** Route params that carry a quote to the confirm-ride screen. */
export function quoteParams(quote: Quote) {
  return {
    quoteId: quote.id,
    fare: String(quote.fare),
    currency: quote.currency,
    distance: String(quote.distance),
    duration: String(quote.duration),
    pricing: JSON.stringify({
      fares: quote.fares,
      surge: quote.surge,
      rush: quote.rush,
      bookingFee: quote.bookingFee,
    }),
  };
}

/** Rebuilds a quote from confirm-ride route params; null when there is none. */
export function quoteFromParams(params: {
  quoteId?: string;
  fare?: string;
  currency?: string;
  distance?: string;
  duration?: string;
  pricing?: string;
}): Quote | null {
  if (!params.quoteId) return null;
  let pricing: Pick<Quote, "fares" | "surge" | "rush" | "bookingFee"> = {};
  try {
    const parsed = params.pricing ? JSON.parse(params.pricing) : null;
    if (parsed && typeof parsed === "object") pricing = parsed;
  } catch {
    /* Older links have no pricing details; the car fare is used. */
  }
  return {
    id: String(params.quoteId),
    fare: Number(params.fare),
    currency: String(params.currency ?? "GHS"),
    distance: Number(params.distance),
    duration: Number(params.duration),
    ...pricing,
  };
}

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
      /** Details for the driver, e.g. "Blue gate, red shirt". */
      pickupNote?: string | null;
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
    vehicle: next.vehicle ?? previous.vehicle ?? null,
    // "Switch to a car" after "cheapest" means the rider picked the vehicle themselves.
    cheapest: next.cheapest || (!!previous.cheapest && !next.vehicle),
    pickupNote: next.pickupNote ?? previous.pickupNote ?? null,
  };
  merged.luggageAssist = merged.bags > 0 || next.luggageAssist;
  return merged;
}

const PREFERENCE_WORDS =
  /\b(?:quiet|music|silent|bags?|suitcases?|luggage|pets?|dog|cat|cool|cold|warm|hot|arrive|cheap|cheapest|premium|bike|okada|keke|pragya|car|taxi|wearing|i'?m|i am|why|price|fare|make it|change|switch|instead|please|thanks?|thank you|hi|hello|hey)\b/i;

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
  const named = vehicleFromText(text) ?? intent.vehicle;
  if (named) return named;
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
export function confirmRideParams(quote: Quote, vehicle: VehicleType, pickupNote?: string | null) {
  return { ...quoteParams(quote), vehicle, ...(pickupNote ? { pickupNote } : {}) };
}

export function shortPlace(address: string) {
  return address.split(",")[0]?.trim() || address;
}

/** Vehicles that suit the rider's luggage and pets. */
function suitable(vehicle: VehicleType, intent: RideIntent | null) {
  if (!intent) return true;
  if (intent.petFriendly || intent.bags > 1) return vehicle === "car";
  if (intent.bags === 1) return vehicle !== "bike";
  return true;
}

/** Cheapest vehicle on this quote that still fits the rider's bags and pets. */
export function cheapestVehicle(quote: Quote, intent: RideIntent | null): VehicleType {
  const options = (["car", "keke", "bike"] as VehicleType[]).filter(
    (vehicle) => suitable(vehicle, intent) && typeof quote.fares?.[vehicle] === "number",
  );
  if (!options.length) return "car";
  return options.reduce((best, vehicle) =>
    fareFor(quote, vehicle) < fareFor(quote, best) ? vehicle : best,
  );
}

/** "Why is it so expensive?", "explain the fare", "how come the price is high". */
export function asksAboutPrice(text: string) {
  return (
    /\b(?:why|how come|explain)\b.*\b(?:price|fare|cost|expensive|much|high)\b/i.test(text) ||
    /\b(?:too|so) (?:expensive|costly|high)\b/i.test(text)
  );
}

/**
 * Plain-English reason for a price, built only from the real quote: distance,
 * time, busy pricing, peak hours and the booking fee. Also points to a cheaper
 * vehicle when there is one.
 */
export function explainFare(quote: Quote, vehicle: VehicleType, intent: RideIntent | null = null) {
  const label = VEHICLE_LABELS[vehicle].toLowerCase();
  const price = fareFor(quote, vehicle);
  const parts = [
    `${formatMoney(price, quote.currency)} for a ${label}: ${formatDistance(quote.distance)}, about ${formatDuration(quote.duration)} with current traffic.`,
  ];
  const surge = quote.surge?.[vehicle] ?? 1;
  if (surge > 1)
    parts.push(
      `More riders than ${label} drivers near you right now, so ${label} prices are ${surge.toFixed(1)}× normal.`,
    );
  if (quote.rush) parts.push("Weekday peak-hour pricing is on.");
  if (surge <= 1 && !quote.rush)
    parts.push("No busy-time pricing is on, so this is the normal price.");
  if (quote.bookingFee)
    parts.push(`It includes a ${formatMoney(quote.bookingFee, quote.currency)} booking fee.`);
  const cheaper = cheapestVehicle(quote, intent);
  const saving = price - fareFor(quote, cheaper);
  if (cheaper !== vehicle && saving >= 0.5)
    parts.push(
      `A ${VEHICLE_LABELS[cheaper].toLowerCase()} is cheaper right now: ${formatMoney(fareFor(quote, cheaper), quote.currency)}.`,
    );
  return parts.join(" ");
}
