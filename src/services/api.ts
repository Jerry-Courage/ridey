/**
 * Mock service layer. Every function is async and returns typed data so it can be
 * swapped for Lovable Cloud calls (server functions / database) without touching UI.
 * TODO(backend): replace bodies with createServerFn calls.
 */
import { TIERS, TRIP_OFFERS, NEARBY_DRIVERS } from "@/lib/mock-data";
import type { FareBreakdown, ForecastPoint, ParsedIntent, TierId, TripOffer, Driver } from "@/lib/types";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BASE_FARE = 18.4;

export function quoteFare(tier: TierId, surge = 1): FareBreakdown {
  const t = TIERS.find((x) => x.id === tier)!;
  const total = +(BASE_FARE * t.multiplier * surge).toFixed(2);
  const platformFee = +(total * 0.18).toFixed(2);
  const fuel = +(total * 0.09).toFixed(2);
  const base = 2.5;
  const driverShare = +(total - platformFee - fuel - base).toFixed(2);
  return { base, driverShare, fuel, platformFee, total };
}

/** Deterministic 45-min fare forecast curve for a tier. */
export function forecastFares(tier: TierId): ForecastPoint[] {
  const now = quoteFare(tier).total;
  return Array.from({ length: 10 }, (_, i) => {
    const minute = i * 5;
    const wave = Math.sin(i / 1.6) * 0.12 - i * 0.012 + (i === 2 ? -0.2 : 0);
    return { minute, price: +(now * (1 + wave)).toFixed(2) };
  });
}

export async function parseIntent(text: string): Promise<ParsedIntent> {
  await delay(900); // TODO(backend): call Lovable AI Gateway via server function
  const t = text.toLowerCase();
  const bags = Number(t.match(/(\d+)\s*bag/)?.[1] ?? 0) || undefined;
  const arriveBy = text.match(/\b(\d{1,2}(:\d{2})?\s*(am|pm))\b/i)?.[1];
  const destination = /sfo|airport/.test(t) ? "SFO · Terminal 2" : /work/.test(t) ? "500 Howard St" : /home/.test(t) ? "1420 Valencia St" : "Destination";
  const tier: TierId = /black|vip/.test(t) ? "black" : bags && bags >= 3 ? "xl" : /cheap/.test(t) ? "smartpool" : "comfort";
  const quiet = /quiet|silent/.test(t) || undefined;
  const parts = [`${TIERS.find((x) => x.id === tier)!.name} to ${destination}`, quiet && "Quiet Mode", bags && `${bags} bags · luggage assist`, arriveBy && `arrive by ${arriveBy}`].filter(Boolean);
  return { destination, quiet, bags, arriveBy, tier, summary: parts.join(" · ") };
}

export async function requestRide(_tier: TierId): Promise<Driver> {
  await delay(1200); // TODO(backend): insert ride request row, subscribe to realtime matching
  return NEARBY_DRIVERS[0]!;
}

export async function fetchTripOffers(): Promise<TripOffer[]> {
  await delay(300);
  return TRIP_OFFERS;
}

export async function analyzeFeedback(text: string): Promise<string[]> {
  await delay(800); // TODO(backend): AI Gateway sentiment + tagging
  const t = text.toLowerCase();
  const tags: string[] = [];
  if (/clean|spotless/.test(t)) tags.push("Clean car");
  if (/smooth|safe|careful/.test(t)) tags.push("Smooth driving");
  if (/friendly|kind|nice/.test(t)) tags.push("Friendly");
  if (/late|slow|wait/.test(t)) tags.push("Pickup delay");
  if (/smell|dirty/.test(t)) tags.push("Cleanliness issue");
  if (/fast|speed|brak/.test(t)) tags.push("Driving concern");
  if (/music|loud/.test(t)) tags.push("Noise / music");
  if (!tags.length) tags.push(t.length > 3 ? "General comment" : "No details");
  return tags;
}
