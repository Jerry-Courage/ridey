import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { getRequiredDriverDocumentIssue } from "@/lib/server/document-expiry";

function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const value =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const drivers = await sql`
      SELECT d.id, d.is_online, d.is_suspended, app.status AS application_status, app.vehicle_type,
        loc.latitude, loc.longitude, loc.updated_at,
        EXISTS (
          SELECT 1 FROM rides active_ride
          WHERE active_ride.driver_id = d.id
            AND active_ride.status IN ('accepted', 'driver_arriving', 'in_progress')
        ) AS has_active_ride
      FROM drivers d
      JOIN driver_applications app ON app.user_id = d.user_id
      LEFT JOIN driver_locations loc ON loc.driver_id = d.id
      WHERE d.user_id = ${user.id} LIMIT 1;
    `;
    const driver = drivers[0];
    if (
      !driver ||
      driver.application_status !== "approved" ||
      !driver.is_online ||
      driver.is_suspended ||
      driver.has_active_ride ||
      driver.latitude == null ||
      driver.longitude == null ||
      new Date(driver.updated_at).getTime() < Date.now() - 90_000
    ) {
      return Response.json({ data: [] });
    }
    const docs = await sql`
      SELECT doc.document_type, doc.status, doc.upload_confirmed, doc.expires_on, app.license_expiry
      FROM driver_documents doc
      JOIN driver_applications app ON app.id = doc.application_id
      WHERE app.user_id = ${user.id} AND doc.deleted_at IS NULL
        AND doc.document_type IN ('identity','license','registration')
      ORDER BY doc.uploaded_at DESC, doc.id DESC;
    `;
    const documentIssue = getRequiredDriverDocumentIssue(docs);
    if (documentIssue) {
      await sql`UPDATE drivers SET is_online = FALSE WHERE id = ${driver.id}`;
      return Response.json({
        data: [],
        error: `Your ${documentIssue} document needs renewal or review before receiving rides.`,
        code: "DRIVER_DOCUMENTS_BLOCKED",
      });
    }
    const candidates = await sql`
      SELECT ride_id, origin_address, destination_address, origin_latitude, origin_longitude,
        destination_latitude, destination_longitude, ride_time, fare_price, currency_code,
        route_distance_m, requested_at, ride_preferences
      FROM rides WHERE status = 'searching' AND driver_id IS NULL
        AND user_id <> ${clerkId}
        AND requested_at > NOW() - INTERVAL '5 minutes'
      ORDER BY requested_at ASC LIMIT 60;
    `;
    const radius = Math.min(50, Math.max(1, Number(process.env.RIDE_MATCH_RADIUS_KM ?? 20)));
    const declined =
      await sql`SELECT ride_id FROM ride_driver_declines WHERE driver_id = ${driver.id}`;
    const declinedIds = new Set(declined.map((row) => Number(row.ride_id)));
    const data = candidates.flatMap((ride) => {
      const requestedType = String(ride.ride_preferences?.vehicleType ?? "car");
      if (requestedType !== String(driver.vehicle_type ?? "car")) return [];
      if (declinedIds.has(Number(ride.ride_id))) return [];
      const pickupDistanceKm = distanceKm(
        { latitude: Number(driver.latitude), longitude: Number(driver.longitude) },
        { latitude: Number(ride.origin_latitude), longitude: Number(ride.origin_longitude) },
      );
      return pickupDistanceKm <= radius
        ? [{ ...ride, pickup_distance_km: Number(pickupDistanceKm.toFixed(1)) }]
        : [];
    });
    return Response.json({ data });
  } catch (error) {
    console.error("Driver ride queue failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to load ride requests." }, { status: 500 });
  }
}
