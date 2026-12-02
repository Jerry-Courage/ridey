import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { TIERS } from "@/lib/mock-data";
import { z } from "zod";
import type {
  FareBreakdown,
  ForecastPoint,
  ParsedIntent,
  TierId,
  TripOffer,
} from "@/lib/types";

export const requestRide = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      pickup: z.any(),
      dropoff: z.any(),
      fare: z.number().finite().nonnegative(),
      tier: z.enum(["eco", "comfort", "smartpool", "black", "xl"]),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: trip, error } = await supabaseAdmin
      .from("account_records")
      .insert({
        user_id: context.userId,
        kind: "trip",
        details: {
          rider_id: context.userId,
          pickup: data.pickup,
          dropoff: data.dropoff,
          fare: data.fare,
          tier: data.tier,
          status: "searching",
        },
      })
      .select("*")
      .single();
    if (error) throw new Error("Could not save your ride request.");
    return trip;
  });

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

export function forecastFares(tier: TierId): ForecastPoint[] {
  const now = quoteFare(tier).total;
  return Array.from({ length: 10 }, (_, i) => {
    const minute = i * 5;
    const wave = Math.sin(i / 1.6) * 0.12 - i * 0.012 + (i === 2 ? -0.2 : 0);
    return { minute, price: +(now * (1 + wave)).toFixed(2) };
  });
}

export async function parseIntent(text: string): Promise<ParsedIntent> {
  await delay(900);
  const t = text.toLowerCase();
  const bags = Number(t.match(/(\d+)\s*bag/)?.[1] ?? 0) || undefined;
  const arriveBy = text.match(/\b(\d{1,2}(:\d{2})?\s*(am|pm))\b/i)?.[1];
  const destination = /sfo|airport/.test(t)
    ? "SFO · Terminal 2"
    : /work/.test(t)
      ? "500 Howard St"
      : /home/.test(t)
        ? "1420 Valencia St"
        : "Destination";
  const tier: TierId = /black|vip/.test(t)
    ? "black"
    : bags && bags >= 3
      ? "xl"
      : /cheap/.test(t)
        ? "smartpool"
        : "comfort";
  const quiet = /quiet|silent/.test(t) || undefined;
  const parts = [
    `${TIERS.find((x) => x.id === tier)!.name} to ${destination}`,
    quiet && "Quiet Mode",
    bags && `${bags} bags · luggage assist`,
    arriveBy && `arrive by ${arriveBy}`,
  ].filter(Boolean);
  return { destination, quiet, bags, arriveBy, tier, summary: parts.join(" · ") };
}

export const fetchTripOffers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: driverRole, error: roleError } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("user_id", context.userId)
      .eq("role", "driver")
      .maybeSingle();
    if (roleError) throw new Error("Could not verify your driver account.");
    if (!driverRole) throw new Error("Forbidden: Driver account required.");

    const { data: tripRecords, error } = await supabaseAdmin
      .from("account_records")
      .select("id,user_id,details")
      .eq("kind", "trip")
      .contains("details", { status: "searching" })
      .neq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Could not load available trips.");

    return tripRecords.flatMap((trip) => {
      if (!trip.details || typeof trip.details !== "object" || Array.isArray(trip.details)) return [];
      const details = trip.details as Record<string, unknown>;
      const fare = Number(details["fare"]);
      if (!Number.isFinite(fare)) return [];
      const pickup = details["pickup"];
      const dropoff = details["dropoff"];
      const address = (value: unknown, fallback: string) => {
        if (typeof value === "string") return value;
        if (value && typeof value === "object" && "address" in value && typeof value.address === "string") {
          return value.address;
        }
        return fallback;
      };
      return [{
        id: trip.id,
        pickup: address(pickup, "Pickup location"),
        dropoff: address(dropoff, "Drop-off location"),
        miles: 4.8,
        minutes: 14,
        payout: +(fare * 0.75).toFixed(2),
        aiScore: 92,
        reason: `Direct rider request for ${String(details["tier"] ?? "requested")} service`,
      }];
    });
  });

export const acceptTrip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      trip_id: z.string().uuid(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: driverRole, error: roleError } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("user_id", context.userId)
      .eq("role", "driver")
      .maybeSingle();
    if (roleError) throw new Error("Could not verify your driver account.");
    if (!driverRole) throw new Error("Forbidden: Driver account required.");

    const { data: trip, error: tripError } = await supabaseAdmin
      .from("account_records")
      .select("id,user_id,details")
      .eq("id", data.trip_id)
      .eq("kind", "trip")
      .maybeSingle();
    if (tripError) throw new Error("Could not load this ride request.");
    if (!trip || trip.user_id === context.userId || !trip.details || typeof trip.details !== "object" || Array.isArray(trip.details)) {
      throw new Error("Trip request not found.");
    }
    const details = trip.details as Record<string, unknown>;
    if (details["status"] !== "searching") throw new Error("This trip is no longer available.");

    const { data: accepted, error: updateError } = await supabaseAdmin
      .from("account_records")
      .update({
        details: { ...details, status: "accepted", driver_id: context.userId },
      })
      .eq("id", data.trip_id)
      .contains("details", { status: "searching" })
      .select("*")
      .maybeSingle();
    if (updateError) throw new Error("Could not accept this ride request.");
    if (!accepted) throw new Error("This trip was accepted by another driver.");
    return { ok: true, trip: accepted };
  });

export async function analyzeFeedback(text: string): Promise<string[]> {
  await delay(800);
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
