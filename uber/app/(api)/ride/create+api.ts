import {
  MAX_UPCOMING,
  REPEAT_DAYS,
  checkScheduledTime,
  cleanRepeat,
  localTimeOf,
} from "@/lib/schedule";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { priceTrip, pricingRuleFromRow, type VehicleType } from "@/lib/server/fare-rates";
import { tidyPickupNote } from "@/lib/server/pickup-note";
import { expireStaleSearches } from "@/lib/server/ride-lifecycle";
import { ridePricing } from "@/lib/server/scheduler";

type Sql = ReturnType<typeof getSql>;

const QUOTE_GONE = {
  error: "That quote expired or has already been used. Review the route for a fresh fare.",
};

/**
 * Books a ride for later (and, for repeat rides, the schedule behind it). The
 * price is worked out for the booked time, without busy-time pricing, and
 * stays fixed.
 */
async function bookAhead(
  sql: Sql,
  {
    clerkId,
    quoteId,
    vehicleType,
    at,
    repeat,
    preferences,
  }: {
    clerkId: string;
    quoteId: string;
    vehicleType: VehicleType;
    at: Date;
    repeat: ReturnType<typeof cleanRepeat>;
    preferences: string;
  },
) {
  const upcoming = await sql`
    SELECT COUNT(*)::int AS count FROM rides WHERE user_id = ${clerkId} AND status = 'scheduled';
  `;
  if (Number(upcoming[0]?.count) >= MAX_UPCOMING)
    return Response.json(
      { error: `You already have ${MAX_UPCOMING} booked rides. Cancel one to book another.` },
      { status: 409 },
    );
  const quotes = await sql`
    UPDATE ride_quotes SET used_at = NOW()
    WHERE id = ${quoteId} AND user_id = ${clerkId} AND expires_at > NOW() AND used_at IS NULL
    RETURNING *;
  `;
  const quote = quotes[0];
  if (!quote) return Response.json(QUOTE_GONE, { status: 409 });
  const rates = await sql`
    SELECT * FROM fare_rates WHERE country_code = ${quote.country_code} AND enabled = TRUE LIMIT 1;
  `;
  if (!rates[0])
    return Response.json({ error: "Fares aren't set up for this area yet." }, { status: 409 });
  const rule = pricingRuleFromRow(rates[0]);
  const price = priceTrip({
    distanceMeters: Number(quote.distance_m),
    durationSeconds: Number(quote.duration_seconds),
    rule,
    at,
  });
  const pricing = ridePricing(rule, price, vehicleType, {
    country_code: quote.country_code,
    distance_m: Number(quote.distance_m),
    duration_seconds: Number(quote.duration_seconds),
  });
  let scheduleId: number | null = null;
  if (repeat !== "none") {
    const schedules = await sql`
      INSERT INTO ride_schedules (
        clerk_id, origin_address, destination_address, origin_latitude, origin_longitude,
        destination_latitude, destination_longitude, stops, distance_m, duration_seconds,
        country_code, vehicle_type, ride_preferences, local_time, days, time_zone
      ) VALUES (
        ${clerkId}, ${quote.origin_address}, ${quote.destination_address},
        ${quote.origin_latitude}, ${quote.origin_longitude},
        ${quote.destination_latitude}, ${quote.destination_longitude},
        ${JSON.stringify(quote.stops ?? [])}::jsonb, ${quote.distance_m}, ${quote.duration_seconds},
        ${quote.country_code}, ${vehicleType}, ${preferences}::jsonb,
        ${localTimeOf(at, rule.timeZone)}, ${REPEAT_DAYS[repeat]}, ${rule.timeZone}
      ) RETURNING id;
    `;
    scheduleId = Number(schedules[0].id);
  }
  const rides = await sql`
    WITH new_ride AS (
      INSERT INTO rides (
        origin_address, destination_address, origin_latitude, origin_longitude,
        destination_latitude, destination_longitude, ride_time, fare_price, driver_id, user_id,
        status, currency_code, route_distance_m, settlement_status, requested_at,
        ride_preferences, stops, scheduled_for, schedule_id, pricing
      ) VALUES (
        ${quote.origin_address}, ${quote.destination_address},
        ${quote.origin_latitude}, ${quote.origin_longitude},
        ${quote.destination_latitude}, ${quote.destination_longitude},
        ${Math.ceil(Number(quote.duration_seconds) / 60)}, ${price.fares[vehicleType]}, NULL,
        ${clerkId}, 'scheduled', ${rule.currencyCode}, ${quote.distance_m}, 'pending', NOW(),
        ${preferences}::jsonb, ${JSON.stringify(quote.stops ?? [])}::jsonb, ${at.toISOString()},
        ${scheduleId}, ${JSON.stringify(pricing)}::jsonb
      )
      RETURNING ride_id, status, fare_price, currency_code, requested_at, scheduled_for, schedule_id
    ), ride_event AS (
      INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
      SELECT ride_id, ${clerkId}, 'ride_scheduled', ${JSON.stringify({ quoteId, repeat })}::jsonb
      FROM new_ride
      RETURNING ride_id
    )
    SELECT new_ride.* FROM new_ride JOIN ride_event USING (ride_id);
  `;
  return Response.json({ data: rides[0] }, { status: 201 });
}

const preferencesJson = (
  value: unknown,
  requestedVehicleType: string,
  pickupNote: string | null,
) => {
  const candidate =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return JSON.stringify({
    quiet: candidate.quiet === true,
    temperature: ["cool", "neutral", "warm"].includes(String(candidate.temperature))
      ? candidate.temperature
      : "neutral",
    luggageAssist: candidate.luggageAssist === true,
    petFriendly: candidate.petFriendly === true,
    bags: Math.min(8, Math.max(0, Math.floor(Number(candidate.bags) || 0))),
    tier: ["eco", "comfort", "black", "xl"].includes(String(candidate.tier))
      ? candidate.tier
      : "eco",
    vehicleType: requestedVehicleType,
    ...(pickupNote ? { pickupNote } : {}),
  });
};

export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const body = await request.json();
    const quoteId = String(body.quoteId ?? "");
    const vehicleType = String(body.vehicleType ?? "car")
      .trim()
      .toLowerCase();
    if (!["car", "bike", "keke"].includes(vehicleType)) {
      return Response.json({ error: "Choose a valid ride type." }, { status: 400 });
    }
    if (!quoteId)
      return Response.json(
        { error: "Calculate a current quote before requesting a ride." },
        { status: 400 },
      );
    const repeat = cleanRepeat(body.repeat);
    const scheduled = body.scheduledFor ? checkScheduledTime(body.scheduledFor) : null;
    if (scheduled?.error) return Response.json({ error: scheduled.error }, { status: 400 });
    if (repeat !== "none" && !scheduled)
      return Response.json({ error: "Pick a time for your repeat ride." }, { status: 400 });
    // Tidied by AI when it's set up (up to about 6 seconds); otherwise kept as typed.
    const pickupNote = await tidyPickupNote(body.pickupNote);
    const sql = getSql();
    if (scheduled?.at) {
      // Whole minutes, so repeat trips line up with this first one.
      const at = new Date(Math.floor(scheduled.at.getTime() / 60_000) * 60_000);
      return await bookAhead(sql, {
        clerkId,
        quoteId,
        vehicleType: vehicleType as VehicleType,
        at,
        repeat,
        preferences: preferencesJson(body.preferences, vehicleType, pickupNote),
      });
    }
    // A forgotten, timed-out request must not block this booking.
    await expireStaleSearches(sql, clerkId);
    const rides = await sql`
      WITH claimed_quote AS (
        UPDATE ride_quotes SET used_at = NOW()
        WHERE id = ${quoteId} AND user_id = ${clerkId}
          AND expires_at > NOW() AND used_at IS NULL
        RETURNING *
      ), new_ride AS (
        INSERT INTO rides (
          origin_address, destination_address, origin_latitude, origin_longitude,
          destination_latitude, destination_longitude, ride_time, fare_price,
          driver_id, user_id, status, currency_code, route_distance_m,
          settlement_status, requested_at, ride_preferences, stops, pricing
        )
        SELECT origin_address, destination_address, origin_latitude, origin_longitude,
          destination_latitude, destination_longitude, CEIL(duration_seconds::numeric / 60)::integer,
          -- The price quoted for the chosen vehicle class; older quotes only have the car price.
          COALESCE((vehicle_fares->>${vehicleType})::numeric, fare_amount), NULL, ${clerkId}, 'searching', currency_code, distance_m,
          'pending', NOW(), ${preferencesJson(body.preferences, vehicleType, pickupNote)}::jsonb,
          stops,
          -- How this fare was worked out, for "Why was I charged this?" after the trip.
          COALESCE(pricing, '{}'::jsonb) || jsonb_build_object(
            'vehicle', ${vehicleType}::text,
            'surge', COALESCE((pricing->'surge'->>${vehicleType})::numeric, 1),
            'country_code', country_code,
            'distance_m', distance_m,
            'duration_seconds', duration_seconds
          )
        FROM claimed_quote
        RETURNING ride_id, status, fare_price, currency_code, requested_at
      ), ride_event AS (
        INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
        SELECT ride_id, ${clerkId}, 'ride_requested', ${JSON.stringify({ quoteId })}::jsonb
        FROM new_ride
        RETURNING ride_id
      )
      SELECT new_ride.* FROM new_ride JOIN ride_event USING (ride_id);
    `;
    if (!rides[0]) return Response.json(QUOTE_GONE, { status: 409 });
    return Response.json({ data: rides[0] }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return Response.json(
        {
          error: "You already have an active ride. Finish or cancel it before requesting another.",
          code: "ACTIVE_RIDE_EXISTS",
        },
        { status: 409 },
      );
    }
    if (error && typeof error === "object" && "code" in error && error.code === "42703")
      // A column from a newer migration is missing: the database hasn't been updated.
      return Response.json(
        {
          error:
            "Ridey's database needs updating for the new fare settings. Run npm run db:migrate:ride-flow in the uber folder.",
          code: "DATABASE_OUTDATED",
        },
        { status: 503 },
      );
    console.error("Ride request failed:", describeError(error));
    return Response.json({ error: "Unable to request this ride right now." }, { status: 500 });
  }
}
