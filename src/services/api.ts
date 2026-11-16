import { createServerFn } from "@tanstack/react-start";
import { getDb, saveDb, type Db, type DbUser } from "../lib/mock-backend";
import { v4 as uuidv4 } from "uuid";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { TIERS, TRIP_OFFERS, NEARBY_DRIVERS } from "@/lib/mock-data";
import { z } from "zod";
import type {
  FareBreakdown,
  ForecastPoint,
  ParsedIntent,
  TierId,
  TripOffer,
  Driver,
} from "@/lib/types";

const JWT_SECRET = "super-secret-local-key";

function issueToken(userId: string): string {
  return jwt.sign({ sub: userId, iat: Math.floor(Date.now() / 1000) }, JWT_SECRET, {
    expiresIn: "7d",
  });
}

const signupInput = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  display_name: z.string().optional(),
  is_driver: z.boolean().optional(),
});
export const signup = createServerFn({ method: "POST" })
  .validator(signupInput.parse)
  .handler(async ({ data }) => {
    const { email, password, display_name, is_driver } = data;
    const db = getDb();
    if (db.users.find((u) => u.email === email)) throw new Error("Email already exists");
    const password_hash = await bcrypt.hash(password, 10);
    const id = uuidv4();
    const newUser = {
      id,
      email,
      password_hash,
      display_name: display_name ?? null,
      is_driver: !!is_driver,
    };
    db.users.push(newUser as DbUser);
    saveDb(db);
    return {
      user: { id, email, display_name, is_driver: !!is_driver },
      token: issueToken(id),
    };
  });

const loginInput = z.object({
  email: z.string().email(),
  password: z.string(),
  is_driver: z.boolean().optional(),
});
export const login = createServerFn({ method: "POST" })
  .validator(loginInput.parse)
  .handler(async ({ data }) => {
    const { email, password, is_driver } = data;
    const db = getDb();
    const user = db.users.find((u) => u.email === email);
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      throw new Error("Invalid credentials");
    if (is_driver !== undefined && !!user.is_driver !== !!is_driver) {
      throw new Error(
        is_driver
          ? "This account is registered as a rider. Please use rider login."
          : "This account is registered as a driver. Please use driver login.",
      );
    }
    return {
      user: {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        is_driver: !!user.is_driver,
      },
      token: issueToken(user.id),
    };
  });

export const requestRide = createServerFn({ method: "POST" })
  .validator(
    z.object({
      rider_id: z.string(),
      pickup: z.any(),
      dropoff: z.any(),
      fare: z.number(),
      tier: z.string(),
    }).parse,
  )
  .handler(async ({ data }) => {
    const { rider_id, pickup, dropoff, fare, tier } = data;
    const db = getDb();
    const trip = {
      id: uuidv4(),
      rider_id,
      pickup,
      dropoff,
      fare,
      tier,
      status: "searching",
      created_at: new Date().toISOString(),
    };
    db.trips.push(trip);
    saveDb(db);
    return trip;
  });

export const fetchProfile = createServerFn({ method: "POST" })
  .validator(z.object({ user_id: z.string() }).parse)
  .handler(async ({ data }) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === data.user_id);
    if (!user) throw new Error("User not found");
    const { password_hash, ...profile } = user;
    return profile;
  });

export const updateProfile = createServerFn({ method: "POST" })
  .validator(
    z.object({
      user_id: z.string(),
      display_name: z.string(),
      phone: z.string(),
      quiet_mode: z.boolean(),
    }).parse,
  )
  .handler(async ({ data }) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === data.user_id);
    if (!user) throw new Error("User not found");
    user.display_name = data.display_name;
    user.phone = data.phone;
    user.quiet_mode = data.quiet_mode;
    saveDb(db);
    return { ok: true };
  });

export const fetchRecords = createServerFn({ method: "POST" })
  .validator(z.object({ user_id: z.string(), kind: z.string() }).parse)
  .handler(async ({ data }) => {
    const db = getDb();
    return db.records.filter((r) => r.user_id === data.user_id && r.kind === data.kind);
  });

export const saveRecord = createServerFn({ method: "POST" })
  .validator(
    z.object({
      user_id: z.string(),
      kind: z.string(),
      details: z.any(),
    }).parse,
  )
  .handler(async ({ data }) => {
    const db = getDb();
    const record = {
      id: uuidv4(),
      user_id: data.user_id,
      kind: data.kind,
      details: data.details,
      created_at: new Date().toISOString(),
    };
    db.records.push(record);
    saveDb(db);
    return record;
  });

export const deleteRecord = createServerFn({ method: "POST" })
  .validator(z.object({ user_id: z.string(), id: z.string() }).parse)
  .handler(async ({ data }) => {
    const db = getDb();
    db.records = db.records.filter((r) => !(r.id === data.id && r.user_id === data.user_id));
    saveDb(db);
    return { ok: true };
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

export const fetchTripOffers = createServerFn({ method: "POST" }).handler(async () => {
  const db = getDb();
  const searching = db.trips.filter((t) => t.status === "searching");
  return searching.map((t) => ({
    id: t.id,
    pickup: typeof t.pickup === "string" ? t.pickup : (t.pickup?.address ?? "Mission & 16th"),
    dropoff: typeof t.dropoff === "string" ? t.dropoff : (t.dropoff?.address ?? "SFO Terminal 2"),
    miles: 4.8,
    minutes: 14,
    payout: +(t.fare * 0.75).toFixed(2),
    aiScore: 92,
    reason: `Direct rider request for ${t.tier} service`,
  }));
});

export const acceptTrip = createServerFn({ method: "POST" })
  .validator(
    z.object({
      trip_id: z.string(),
      driver_id: z.string(),
    }).parse,
  )
  .handler(async ({ data }) => {
    const db = getDb();
    const trip = db.trips.find((t) => t.id === data.trip_id);
    if (!trip) throw new Error("Trip not found");
    trip.status = "accepted";
    trip.driver_id = data.driver_id;
    saveDb(db);
    return { ok: true, trip };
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
