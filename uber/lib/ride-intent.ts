import type { RideIntent, RidePreferences, RideTemperature, RideTier } from "@/types/type";

const allowedTiers: RideTier[] = ["eco", "comfort", "black", "xl"];

function cleanPlace(value: string): string | null {
  const place = value
    .replace(
      /\b(?:with|carrying|bring|arrive|arriving|by|before|quiet|no music|pet friendly|dog|cat|cheap|cheapest|i'?m|i am|i'?ll be|i will be|wearing|look for)\b.*$/i,
      "",
    )
    // "drop me opposite Melcom" -> search for "Melcom".
    .replace(
      /^(?:(?:right\s+)?(?:near|opposite|behind|beside|close to|in front of|around|at)\s+)+/i,
      "",
    )
    .replace(/[.!?,;]+$/g, "")
    .trim();
  return place.length >= 2 ? place.slice(0, 120) : null;
}

/** Ghana names for vehicle types: okada is a bike, pragya a keke. */
export function vehicleFromText(text: string): "car" | "bike" | "keke" | null {
  if (/\b(?:okada|motor ?bikes?|motorcycles?|bikes?)\b/i.test(text)) return "bike";
  if (/\b(?:keke|tricycles?|tuk[- ]?tuks?|pragya|aboboyaa)\b/i.test(text)) return "keke";
  if (/\b(?:car|taxi|sedan|dropping)\b/i.test(text)) return "car";
  return null;
}

/** "I'm by the blue gate, wearing a red shirt" -> a note for the driver. */
export function pickupNoteFromText(text: string): string | null {
  const parts = text.match(
    /\b(?:(?:i'?m|i am|i'?ll be|i will be)\s+(?:at|by|in front of|opposite|beside|near|behind|under|wearing|in a|holding|standing|sitting)|wearing|look for)\b[^.!?;]*/gi,
  );
  if (!parts?.length) return null;
  const note = parts
    .map((part) =>
      part
        .trim()
        .replace(/[,\s]+$/, "")
        .replace(/^\w/, (letter) => letter.toUpperCase()),
    )
    .join(". ");
  return note.slice(0, 160) || null;
}

function makeSummary(intent: Omit<RideIntent, "summary">): string {
  const tierName = { eco: "Eco", comfort: "Comfort", black: "Black", xl: "XL" }[intent.tier];
  return [
    `${tierName} ride`,
    intent.pickup && `from ${intent.pickup}`,
    intent.destination && `to ${intent.destination}`,
    intent.quiet && "quiet cabin",
    intent.temperature !== "neutral" && `${intent.temperature} temperature`,
    intent.bags > 0 && `${intent.bags} ${intent.bags === 1 ? "bag" : "bags"}`,
    intent.petFriendly && "pet friendly",
    intent.arriveBy && `arrive by ${intent.arriveBy}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function parseLocalRideIntent(text: string, preferences: RidePreferences): RideIntent {
  const request = text.trim().slice(0, 1000);
  const pickupMatch = request.match(/\bfrom\s+(.+?)(?=\s+to\s+|[,;.!?]|$)/i);
  const destinationMatch = request.match(
    /\b(?:headed to|going to|drop me at|drop me|take me to|to)\s+(.+?)(?=\s+(?:with|carrying|bring|arrive|arriving|by|before|quiet|no music|pet friendly|and make|in a|i'?m|i am|wearing)\b|[,;.!?]|$)/i,
  );
  const pickup = pickupMatch ? cleanPlace(pickupMatch[1]) : null;
  const destination = destinationMatch ? cleanPlace(destinationMatch[1]) : null;
  const bagMatch = request.match(/\b(\d{1,2})\s+(?:bags?|suitcases?)\b/i);
  const bags = bagMatch ? Math.max(0, Math.min(20, Number(bagMatch[1]))) : preferences.bags;
  const timeMatch =
    request.match(/\b(?:arrive|arriving|there)\s+by\s+([0-2]?\d(?::[0-5]\d)?\s*(?:am|pm)?)\b/i) ??
    request.match(/\bby\s+([0-2]?\d:[0-5]\d\s*(?:am|pm)?)\b/i);
  const temperature: RideTemperature = /\b(?:cool|cold|chilly)\b/i.test(request)
    ? "cool"
    : /\b(?:warm|hot)\b/i.test(request)
      ? "warm"
      : preferences.temperature;
  const tier: RideTier = /\b(?:black|vip|premium|luxury)\b/i.test(request)
    ? "black"
    : /\b(?:xl|extra.?large|more room)\b/i.test(request)
      ? "xl"
      : /\b(?:eco|cheap|economy|cheapest)\b/i.test(request)
        ? "eco"
        : "comfort";

  const intent: Omit<RideIntent, "summary"> = {
    pickup,
    destination,
    quiet: /\b(?:quiet|no music|no talking|silent)\b/i.test(request) || preferences.quiet,
    temperature,
    luggageAssist: bags > 0 || preferences.luggageAssist,
    petFriendly: /\b(?:pet|dog|cat)\b/i.test(request) || preferences.petFriendly,
    bags,
    arriveBy: timeMatch?.[1]?.trim() ?? null,
    tier,
    vehicle: vehicleFromText(request),
    cheapest: /\b(?:cheap|cheapest|cheaper|lowest price|least expensive|budget|save money)\b/i.test(
      request,
    ),
    pickupNote: pickupNoteFromText(request),
  };
  return { ...intent, summary: makeSummary(intent) };
}

export function normalizeRideIntent(value: Partial<RideIntent>, fallback: RideIntent): RideIntent {
  const tier = allowedTiers.includes(value.tier as RideTier)
    ? (value.tier as RideTier)
    : fallback.tier;
  const temperature: RideTemperature =
    value.temperature === "cool" || value.temperature === "warm"
      ? value.temperature
      : value.temperature === "neutral"
        ? "neutral"
        : fallback.temperature;
  const intent: Omit<RideIntent, "summary"> = {
    pickup:
      (typeof value.pickup === "string" && value.pickup.trim().slice(0, 120)) || fallback.pickup,
    destination:
      (typeof value.destination === "string" && value.destination.trim().slice(0, 120)) ||
      fallback.destination,
    quiet: typeof value.quiet === "boolean" ? value.quiet : fallback.quiet,
    temperature,
    luggageAssist:
      typeof value.luggageAssist === "boolean" ? value.luggageAssist : fallback.luggageAssist,
    petFriendly: typeof value.petFriendly === "boolean" ? value.petFriendly : fallback.petFriendly,
    bags:
      typeof value.bags === "number" && Number.isFinite(value.bags)
        ? Math.max(0, Math.min(20, Math.round(value.bags)))
        : fallback.bags,
    arriveBy:
      (typeof value.arriveBy === "string" && value.arriveBy.trim().slice(0, 40)) ||
      fallback.arriveBy,
    tier,
    vehicle:
      value.vehicle === "car" || value.vehicle === "bike" || value.vehicle === "keke"
        ? value.vehicle
        : (fallback.vehicle ?? null),
    cheapest: typeof value.cheapest === "boolean" ? value.cheapest : !!fallback.cheapest,
    pickupNote:
      (typeof value.pickupNote === "string" && value.pickupNote.trim().slice(0, 160)) ||
      (fallback.pickupNote ?? null),
  };
  return { ...intent, summary: makeSummary(intent) };
}
