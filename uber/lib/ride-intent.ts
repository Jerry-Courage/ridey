import type { RideIntent, RidePreferences, RideTemperature, RideTier } from "@/types/type";

const allowedTiers: RideTier[] = ["eco", "comfort", "black", "xl"];

function cleanPlace(value: string): string | null {
  const place = value
    .replace(
      /\b(?:with|carrying|bring|arrive|arriving|by|before|quiet|no music|pet friendly|dog|cat)\b.*$/i,
      "",
    )
    .replace(/[.!?,;]+$/g, "")
    .trim();
  return place.length >= 2 ? place.slice(0, 120) : null;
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
    /\b(?:headed to|going to|drop me at|take me to|to)\s+(.+?)(?=\s+(?:with|carrying|bring|arrive|arriving|by|before|quiet|no music|pet friendly|and make|in a)\b|[,;.!?]|$)/i,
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
    pickup: typeof value.pickup === "string" ? value.pickup.slice(0, 120) : fallback.pickup,
    destination:
      typeof value.destination === "string"
        ? value.destination.slice(0, 120)
        : fallback.destination,
    quiet: typeof value.quiet === "boolean" ? value.quiet : fallback.quiet,
    temperature,
    luggageAssist:
      typeof value.luggageAssist === "boolean" ? value.luggageAssist : fallback.luggageAssist,
    petFriendly: typeof value.petFriendly === "boolean" ? value.petFriendly : fallback.petFriendly,
    bags:
      typeof value.bags === "number" && Number.isFinite(value.bags)
        ? Math.max(0, Math.min(20, Math.round(value.bags)))
        : fallback.bags,
    arriveBy: typeof value.arriveBy === "string" ? value.arriveBy.slice(0, 40) : fallback.arriveBy,
    tier,
  };
  return { ...intent, summary: makeSummary(intent) };
}
