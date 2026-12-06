import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { tidyPickupNote } from "@/lib/server/pickup-note";
import { expireStaleSearches } from "@/lib/server/ride-lifecycle";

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
    // Tidied by AI when it's set up (up to about 6 seconds); otherwise kept as typed.
    const pickupNote = await tidyPickupNote(body.pickupNote);
    const sql = getSql();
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
          settlement_status, requested_at, ride_preferences
        )
        SELECT origin_address, destination_address, origin_latitude, origin_longitude,
          destination_latitude, destination_longitude, CEIL(duration_seconds::numeric / 60)::integer,
          -- The price quoted for the chosen vehicle class; older quotes only have the car price.
          COALESCE((vehicle_fares->>${vehicleType})::numeric, fare_amount), NULL, ${clerkId}, 'searching', currency_code, distance_m,
          'pending', NOW(), ${preferencesJson(body.preferences, vehicleType, pickupNote)}::jsonb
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
    if (!rides[0])
      return Response.json(
        {
          error: "That quote expired or has already been used. Review the route for a fresh fare.",
        },
        { status: 409 },
      );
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
