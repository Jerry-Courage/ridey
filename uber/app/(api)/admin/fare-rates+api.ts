import {
  authenticatedClerkUserId,
  forbiddenResponse,
  isRideyAdmin,
  unauthorizedResponse,
} from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { PRICING_DEFAULTS, parseFareRateInput } from "@/lib/server/fare-rates";

export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  try {
    const sql = getSql();
    const rates = await sql`
      SELECT id, country_code, currency_code, base_fare, per_kilometer, per_minute, minimum_fare,
        booking_fee, bike_multiplier, keke_multiplier, rush_hour_multiplier, surge_max,
        rounding_step, time_zone, enabled, updated_at
      FROM fare_rates ORDER BY enabled DESC, country_code, currency_code;
    `;
    return Response.json({ data: rates });
  } catch (error) {
    console.error("Fare-rate read failed:", describeError(error));
    return Response.json({ error: "Unable to load fare settings." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  try {
    const parsed = parseFareRateInput(await request.json());
    if (!parsed.data) return Response.json({ error: parsed.error }, { status: 400 });
    const { countryCode, currencyCode, baseFare, perKilometer, perMinute, minimumFare } =
      parsed.data;
    const settings = { ...PRICING_DEFAULTS, ...stripUndefined(parsed.data) };
    const sql = getSql();
    const [rows] = await sql
      .transaction((tx) => [
        tx`UPDATE fare_rates SET enabled = FALSE WHERE country_code = ${countryCode}`,
        tx`
        INSERT INTO fare_rates(
          country_code, currency_code, base_fare, per_kilometer, per_minute, minimum_fare,
          booking_fee, bike_multiplier, keke_multiplier, rush_hour_multiplier, surge_max,
          rounding_step, time_zone, enabled, updated_at
        )
        VALUES (
          ${countryCode}, ${currencyCode}, ${baseFare}, ${perKilometer}, ${perMinute}, ${minimumFare},
          ${settings.bookingFee}, ${settings.bikeMultiplier}, ${settings.kekeMultiplier},
          ${settings.rushHourMultiplier}, ${settings.surgeMax}, ${settings.roundingStep},
          ${settings.timeZone}, TRUE, NOW()
        )
        ON CONFLICT (country_code, currency_code) DO UPDATE SET
          base_fare = EXCLUDED.base_fare, per_kilometer = EXCLUDED.per_kilometer,
          per_minute = EXCLUDED.per_minute, minimum_fare = EXCLUDED.minimum_fare,
          booking_fee = EXCLUDED.booking_fee, bike_multiplier = EXCLUDED.bike_multiplier,
          keke_multiplier = EXCLUDED.keke_multiplier,
          rush_hour_multiplier = EXCLUDED.rush_hour_multiplier, surge_max = EXCLUDED.surge_max,
          rounding_step = EXCLUDED.rounding_step, time_zone = EXCLUDED.time_zone,
          enabled = TRUE, updated_at = NOW()
        RETURNING id, country_code, currency_code, base_fare, per_kilometer, per_minute, minimum_fare,
          booking_fee, bike_multiplier, keke_multiplier, rush_hour_multiplier, surge_max,
          rounding_step, time_zone, enabled;
      `,
      ])
      .then((results) => [results[1]]);
    return Response.json({ data: rows[0] });
  } catch (error) {
    console.error("Fare-rate save failed:", describeError(error));
    return Response.json({ error: "Unable to save fare settings." }, { status: 500 });
  }
}

function stripUndefined<T extends object>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as Partial<T>;
}
