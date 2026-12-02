import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { calculateFareAmount } from "@/lib/server/fare-rates";
import { getCountryCodeAt, getGeoapifyQuote } from "@/lib/server/geo";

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
    const [route, countryCode] = await Promise.all([
      getGeoapifyQuote(origin, destination),
      getCountryCodeAt(origin.latitude, origin.longitude),
    ]);
    const sql = getSql();
    const rates = await sql`
      SELECT currency_code, base_fare, per_kilometer, per_minute, minimum_fare
      FROM fare_rates WHERE country_code = ${countryCode} AND enabled = TRUE LIMIT 1;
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
    const fareAmount = calculateFareAmount({
      distanceMeters: route.distanceMeters,
      durationSeconds: route.durationSeconds,
      rate: {
        currencyCode: String(rate.currency_code).trim(),
        baseFare: Number(rate.base_fare),
        perKilometer: Number(rate.per_kilometer),
        perMinute: Number(rate.per_minute),
        minimumFare: Number(rate.minimum_fare),
      },
    });
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    const quotes = await sql`
      INSERT INTO ride_quotes(
        user_id, origin_address, destination_address, origin_latitude, origin_longitude,
        destination_latitude, destination_longitude, distance_m, duration_seconds,
        country_code, currency_code, fare_amount, expires_at
      ) VALUES (
        ${clerkId}, ${body.originAddress.trim()}, ${body.destinationAddress.trim()},
        ${origin.latitude}, ${origin.longitude}, ${destination.latitude}, ${destination.longitude},
        ${route.distanceMeters}, ${route.durationSeconds}, ${countryCode}, ${rate.currency_code}, ${fareAmount}, ${expiresAt.toISOString()}
      ) RETURNING id, currency_code, fare_amount, distance_m, duration_seconds, expires_at;
    `;
    return Response.json({ data: quotes[0] });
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
    console.error("Fare quote failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to calculate a ride quote right now." }, { status: 503 });
  }
}
