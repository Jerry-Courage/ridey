import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import {
  VEHICLE_TYPES,
  priceTrip,
  pricingRuleFromRow,
  type MarketLoad,
  type VehicleType,
} from "@/lib/server/fare-rates";
import { getCountryCodeAt, getGeoapifyQuote } from "@/lib/server/geo";
import { cleanStops } from "@/lib/stops";

/** Busy pricing compares riders waiting and free drivers within this radius of the pickup. */
const MARKET_RADIUS_KM = 5;

function validPoint(point: unknown): point is { latitude: number; longitude: number } {
  if (!point || typeof point !== "object") return false;
  const value = point as { latitude?: unknown; longitude?: unknown };
  return (
    typeof value.latitude === "number" &&
    Number.isFinite(value.latitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&
    typeof value.longitude === "number" &&
    Number.isFinite(value.longitude) &&
    value.longitude >= -180 &&
    value.longitude <= 180
  );
}

/** Riders searching and free, online drivers near the pickup, per vehicle class. */
async function marketLoad(
  sql: ReturnType<typeof getSql>,
  origin: { latitude: number; longitude: number },
): Promise<MarketLoad> {
  const { latitude, longitude } = origin;
  const rows = await sql`
    WITH demand AS (
      SELECT COALESCE(r.ride_preferences->>'vehicleType', 'car') AS vehicle_type, COUNT(*)::int AS n
      FROM rides r
      WHERE r.status = 'searching' AND r.requested_at > NOW() - INTERVAL '10 minutes'
        AND 6371 * 2 * ASIN(SQRT(
          POWER(SIN(RADIANS(r.origin_latitude - ${latitude}) / 2), 2) +
          COS(RADIANS(${latitude})) * COS(RADIANS(r.origin_latitude)) *
          POWER(SIN(RADIANS(r.origin_longitude - ${longitude}) / 2), 2)
        )) <= ${MARKET_RADIUS_KM}
      GROUP BY 1
    ), supply AS (
      SELECT COALESCE(app.vehicle_type, 'car') AS vehicle_type, COUNT(*)::int AS n
      FROM drivers d
      JOIN driver_applications app ON app.user_id = d.user_id AND app.status = 'approved'
      JOIN driver_locations dl ON dl.driver_id = d.id
      WHERE d.is_online = TRUE AND d.is_suspended = FALSE
        AND dl.updated_at > NOW() - INTERVAL '90 seconds'
        AND NOT EXISTS (
          SELECT 1 FROM rides busy WHERE busy.driver_id = d.id
            AND busy.status IN ('accepted', 'driver_arriving', 'in_progress')
        )
        AND 6371 * 2 * ASIN(SQRT(
          POWER(SIN(RADIANS(dl.latitude - ${latitude}) / 2), 2) +
          COS(RADIANS(${latitude})) * COS(RADIANS(dl.latitude)) *
          POWER(SIN(RADIANS(dl.longitude - ${longitude}) / 2), 2)
        )) <= ${MARKET_RADIUS_KM}
      GROUP BY 1
    )
    SELECT v.vehicle_type, COALESCE(demand.n, 0) AS demand, COALESCE(supply.n, 0) AS supply
    FROM (VALUES ('car'), ('keke'), ('bike')) AS v(vehicle_type)
    LEFT JOIN demand USING (vehicle_type)
    LEFT JOIN supply USING (vehicle_type);
  `;
  const load: MarketLoad = {};
  for (const row of rows) {
    const type = String(row.vehicle_type) as VehicleType;
    if (VEHICLE_TYPES.includes(type))
      load[type] = { demand: Number(row.demand) || 0, supply: Number(row.supply) || 0 };
  }
  return load;
}

export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const body = await request.json();
    const { origin, destination } = body;
    if (
      !validPoint(origin) ||
      !validPoint(destination) ||
      typeof body.originAddress !== "string" ||
      typeof body.destinationAddress !== "string"
    ) {
      return Response.json({ error: "Add a valid pickup and destination." }, { status: 400 });
    }
    const stops = cleanStops(body.stops);
    const [route, countryCode] = await Promise.all([
      getGeoapifyQuote(origin, destination, stops),
      getCountryCodeAt(origin.latitude, origin.longitude),
    ]);
    const sql = getSql();
    const rates = await sql`
      SELECT * FROM fare_rates WHERE country_code = ${countryCode} AND enabled = TRUE LIMIT 1;
    `;
    const rate = rates[0];
    if (!rate) {
      return Response.json(
        {
          error: `Ridey does not have active fare rates for ${countryCode} yet. Ask an admin to set the local rates.`,
          code: "FARE_RATE_NOT_CONFIGURED",
          countryCode,
        },
        { status: 409 },
      );
    }
    const rule = pricingRuleFromRow(rate);
    let market: MarketLoad = {};
    if (rule.surgeMax > 1) {
      // Busy pricing is a bonus; a failed lookup just means normal prices.
      market = await marketLoad(sql, origin).catch(() => ({}));
    }
    const price = priceTrip({
      distanceMeters: route.distanceMeters,
      durationSeconds: route.durationSeconds,
      rule,
      market,
    });
    // The rates go with the quote so each ride can later explain its own fare.
    const pricing = { rush: price.rush, surge: price.surge, booking_fee: price.bookingFee, rule };
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    const quotes = await sql`
      INSERT INTO ride_quotes(
        user_id, origin_address, destination_address, origin_latitude, origin_longitude,
        destination_latitude, destination_longitude, distance_m, duration_seconds,
        country_code, currency_code, fare_amount, vehicle_fares, pricing, stops, expires_at
      ) VALUES (
        ${clerkId}, ${body.originAddress.trim()}, ${body.destinationAddress.trim()},
        ${origin.latitude}, ${origin.longitude}, ${destination.latitude}, ${destination.longitude},
        ${route.distanceMeters}, ${route.durationSeconds}, ${countryCode}, ${rule.currencyCode},
        ${price.fares.car}, ${JSON.stringify(price.fares)}::jsonb, ${JSON.stringify(pricing)}::jsonb,
        ${JSON.stringify(stops)}::jsonb, ${expiresAt.toISOString()}
      ) RETURNING id, currency_code, fare_amount, distance_m, duration_seconds, expires_at;
    `;
    return Response.json({
      data: {
        ...quotes[0],
        fares: price.fares,
        rush: price.rush,
        surge: price.surge,
        booking_fee: price.bookingFee,
        stops,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "GEOAPIFY_API_KEY is not configured on the server.")
      return Response.json(
        { error: "Route and local-currency quotes need a server-side Geoapify key." },
        { status: 503 },
      );
    if (message === "ROUTE_NOT_FOUND")
      return Response.json(
        { error: "We could not find a driving route between those locations." },
        { status: 422 },
      );
    if (message === "COUNTRY_NOT_FOUND")
      return Response.json(
        { error: "We could not identify the pickup country for local fare calculation." },
        { status: 422 },
      );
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
    console.error("Fare quote failed:", describeError(error));
    return Response.json({ error: "Unable to calculate a ride quote right now." }, { status: 503 });
  }
}
