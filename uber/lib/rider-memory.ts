/** What Copilot remembers about a rider: saved places, past trips and usual times. */

import type { Place } from "@/lib/copilot";

export type SavedPlace = {
  id: number;
  label: string;
  address: string;
  latitude: number;
  longitude: number;
};

/** Labels offered first when saving a place. */
export const PLACE_LABELS = ["Home", "Work", "Campus", "Gym", "Church"] as const;

export const MAX_SAVED_PLACES = 20;
export const MAX_LABEL_LENGTH = 40;

/** "  mum's   house " -> "Mum's house"; null when empty or too long. */
export function cleanLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const label = value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (label.length < 2 || label.length > MAX_LABEL_LENGTH) return null;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const simplify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** "my mum's house" and "mums house" both match a place saved as "Mum's house". */
const labelKey = (label: string) =>
  simplify(label)
    .replace(/^(?:my|our|the)\s+/, "")
    .replace(/'s\b/g, "s")
    .replace(/'/g, "");

/**
 * The saved place a rider means: "take me home", "go to work", "drop me at
 * mum's house", or just "home". Null when the message names no saved place.
 */
export function matchSavedPlace(text: string, places: SavedPlace[]): SavedPlace | null {
  const message = ` ${labelKey(text)} `;
  if (!places.length || message.trim().length < 2) return null;
  const sorted = [...places].sort((a, b) => b.label.length - a.label.length);
  for (const place of sorted) {
    const key = labelKey(place.label);
    if (key.length >= 2 && message.includes(` ${key} `)) return place;
  }
  return null;
}

/** "Take me home" when Home isn't saved yet: which label the rider meant. */
export function mentionsCommonLabel(text: string): string | null {
  const match = simplify(text).match(
    /\b(?:take me|go|going|drop me|head|heading|ride)\s+(?:to\s+)?(?:my\s+)?(home|work|office|campus|school|gym|church)\b/,
  );
  if (!match) return null;
  const word = match[1] === "office" ? "work" : match[1] === "school" ? "campus" : match[1];
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * "Save this as home", "my work is Airport City", "remember Adum as mum's place".
 * Returns the label and, when given, the place to search for.
 */
export function parseSaveRequest(text: string): { label: string; query: string | null } | null {
  const value = text.trim().replace(/[.!?]+$/, "");
  let match = value.match(
    /^(?:please\s+)?(?:save|remember|set)\s+(?:this|it|that|here)\s+as\s+(?:my\s+)?(.{2,40})$/i,
  );
  if (match) {
    const label = cleanLabel(match[1]);
    return label ? { label, query: null } : null;
  }
  match = value.match(
    /^(?:please\s+)?(?:save|remember|set)\s+(.{2,80}?)\s+as\s+(?:my\s+)?(.{2,40})$/i,
  );
  if (match) {
    const label = cleanLabel(match[2]);
    return label ? { label, query: match[1].trim() } : null;
  }
  match = value.match(
    /^my\s+(home|work|office|campus|school|gym|church)\s+is\s+(?:at\s+)?(.{2,80})$/i,
  );
  if (match) {
    const label = cleanLabel(match[1].toLowerCase() === "office" ? "work" : match[1]);
    return label ? { label, query: match[2].trim() } : null;
  }
  return null;
}

/** "Same as yesterday", "same trip as last time", "again", "repeat my last ride". */
export function asksForRepeat(text: string): "yesterday" | "last" | null {
  const value = simplify(text);
  if (/\bsame\b.*\byesterday\b|\byesterday'?s (?:trip|ride)\b/.test(value)) return "yesterday";
  if (
    /\bsame\b.*\b(?:last time|before|again|last (?:trip|ride))\b|\b(?:repeat|redo)\b.*\b(?:last|previous)\b|^(?:same again|again)$/.test(
      value,
    )
  )
    return "last";
  return null;
}

/** A past trip, as the ride list returns it. */
export type PastRide = {
  origin_address: string;
  destination_address: string;
  origin_latitude: number | string;
  origin_longitude: number | string;
  destination_latitude: number | string;
  destination_longitude: number | string;
  status?: string;
  requested_at?: string | null;
  created_at: string;
};

const placeOf = (address: string, latitude: unknown, longitude: unknown): Place | null => {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!address?.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const [title, ...rest] = address.split(",");
  return {
    latitude: lat,
    longitude: lng,
    address,
    title: title.trim(),
    subtitle: rest.join(",").trim() || undefined,
  };
};

const startedAt = (ride: PastRide) => new Date(ride.requested_at ?? ride.created_at);

/**
 * The trip to repeat: yesterday's first finished trip (or the latest one when
 * asked for "last time"). Only finished trips count.
 */
export function tripToRepeat(
  rides: PastRide[] | null | undefined,
  which: "yesterday" | "last",
  now = new Date(),
): { pickup: Place; destination: Place; when: Date } | null {
  if (!Array.isArray(rides)) return null;
  const done = rides
    .filter((ride) => ride.status === "completed")
    .sort((a, b) => startedAt(b).getTime() - startedAt(a).getTime());
  let ride: PastRide | undefined;
  if (which === "yesterday") {
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const sameDay = (date: Date) =>
      date.getFullYear() === yesterday.getFullYear() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getDate() === yesterday.getDate();
    const onDay = done.filter((item) => sameDay(startedAt(item)));
    // Yesterday's trip closest to this time of day, e.g. the morning one in the morning.
    const minutes = (date: Date) => date.getHours() * 60 + date.getMinutes();
    ride = onDay.sort(
      (a, b) =>
        Math.abs(minutes(startedAt(a)) - minutes(now)) -
        Math.abs(minutes(startedAt(b)) - minutes(now)),
    )[0];
  } else ride = done[0];
  if (!ride) return null;
  const pickup = placeOf(ride.origin_address, ride.origin_latitude, ride.origin_longitude);
  const destination = placeOf(
    ride.destination_address,
    ride.destination_latitude,
    ride.destination_longitude,
  );
  return pickup && destination ? { pickup, destination, when: startedAt(ride) } : null;
}

export type TripSuggestion = { place: Place; label: string; reason: string };

const timeLabel = (hour: number) => {
  const h = hour % 12 || 12;
  return `${h} ${hour < 12 ? "am" : "pm"}`;
};

/**
 * Where the rider probably wants to go now, from their own history: a place
 * they've gone at least twice around this time on similar days. Falls back to
 * saved Work/Campus on weekday mornings and Home in the evening.
 */
export function suggestTrip(
  rides: PastRide[] | null | undefined,
  saved: SavedPlace[],
  now = new Date(),
): TripSuggestion | null {
  const weekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6;
  const minutesOf = (date: Date) => date.getHours() * 60 + date.getMinutes();
  const counts = new Map<string, { place: Place; count: number; hour: number }>();
  for (const ride of Array.isArray(rides) ? rides : []) {
    if (ride.status !== "completed") continue;
    const at = startedAt(ride);
    if (!Number.isFinite(at.getTime())) continue;
    if (now.getTime() - at.getTime() > 60 * 86_400_000) continue;
    if (weekend(at) !== weekend(now)) continue;
    const gap = Math.abs(minutesOf(at) - minutesOf(now));
    if (Math.min(gap, 1440 - gap) > 75) continue;
    const place = placeOf(
      ride.destination_address,
      ride.destination_latitude,
      ride.destination_longitude,
    );
    if (!place) continue;
    const key = ride.destination_address.trim().toLowerCase();
    const entry = counts.get(key) ?? { place, count: 0, hour: at.getHours() };
    entry.count += 1;
    counts.set(key, entry);
  }
  const usual = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  if (usual && usual.count >= 2) {
    const named = saved.find(
      (item) =>
        Math.abs(item.latitude - usual.place.latitude) < 0.0015 &&
        Math.abs(item.longitude - usual.place.longitude) < 0.0015,
    );
    return {
      place: named ? savedToPlace(named) : usual.place,
      label: named?.label ?? usual.place.title ?? usual.place.address,
      reason: `You often go here around ${timeLabel(usual.hour)}`,
    };
  }
  const hour = now.getHours();
  const find = (...labels: string[]) =>
    saved.find((item) => labels.includes(item.label.toLowerCase()));
  if (!weekend(now) && hour >= 5 && hour < 10) {
    const morning = find("work", "campus", "office", "school");
    if (morning)
      return { place: savedToPlace(morning), label: morning.label, reason: "Heading out?" };
  }
  if (hour >= 16 || hour < 2) {
    const home = find("home");
    if (home) return { place: savedToPlace(home), label: home.label, reason: "Going home?" };
  }
  return null;
}

export function savedToPlace(place: SavedPlace): Place {
  const [title, ...rest] = place.address.split(",");
  return {
    latitude: place.latitude,
    longitude: place.longitude,
    address: place.address,
    title: place.label,
    subtitle: [title.trim(), ...rest].join(",").trim() || undefined,
  };
}
