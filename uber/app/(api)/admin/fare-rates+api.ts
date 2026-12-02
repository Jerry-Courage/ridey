import {
  authenticatedClerkUserId,
  forbiddenResponse,
  isRideyAdmin,
  unauthorizedResponse,
} from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { parseFareRateInput } from "@/lib/server/fare-rates";

export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  try {
    const sql = getSql();
    const rates =
      await sql`SELECT id, country_code, currency_code, base_fare, per_kilometer, per_minute, minimum_fare, enabled, updated_at FROM fare_rates ORDER BY country_code, currency_code`;
    return Response.json({ data: rates });
  } catch (error) {
    console.error("Fare-rate read failed:", error instanceof Error ? error.name : "unknown");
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
    const sql = getSql();
    const [rows] = await sql
      .transaction((tx) => [
        tx`UPDATE fare_rates SET enabled = FALSE WHERE country_code = ${countryCode}`,
        tx`
        INSERT INTO fare_rates(country_code, currency_code, base_fare, per_kilometer, per_minute, minimum_fare, enabled, updated_at)
        VALUES (${countryCode}, ${currencyCode}, ${baseFare}, ${perKilometer}, ${perMinute}, ${minimumFare}, TRUE, NOW())
        ON CONFLICT (country_code, currency_code) DO UPDATE SET
          base_fare = EXCLUDED.base_fare, per_kilometer = EXCLUDED.per_kilometer,
          per_minute = EXCLUDED.per_minute, minimum_fare = EXCLUDED.minimum_fare,
          enabled = TRUE, updated_at = NOW()
        RETURNING id, country_code, currency_code, base_fare, per_kilometer, per_minute, minimum_fare, enabled;
      `,
      ])
      .then((results) => [results[1]]);
    return Response.json({ data: rows[0] });
  } catch (error) {
    console.error("Fare-rate save failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to save fare settings." }, { status: 500 });
  }
}
