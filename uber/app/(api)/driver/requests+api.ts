import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { getRequiredDriverDocumentIssue } from "@/lib/server/document-expiry";
import { runScheduler } from "@/lib/server/scheduler";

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
      driver.is_suspended
    ) {
      return Response.json({ data: [], online: false });
    }
    if (driver.has_active_ride)
      return Response.json({ data: [], online: true, reason: "ACTIVE_RIDE" });
    // Riders can't be matched to a driver whose position is older than 90 seconds;
    // tell the app so it can send a fresh fix instead of showing an empty queue.
    if (
      driver.latitude == null ||
      driver.longitude == null ||
      new Date(driver.updated_at).getTime() < Date.now() - 90_000
    ) {
      return Response.json({ data: [], online: true, reason: "LOCATION_STALE" });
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
        online: false,
        error: `Your ${documentIssue} document needs renewal or review before receiving rides.`,
        code: "DRIVER_DOCUMENTS_BLOCKED",
      });
    }
    // Booked-ahead rides that are due join the queue now.
    await runScheduler(sql);
    const candidates = await sql`
      SELECT r.ride_id, r.origin_address, r.destination_address, r.origin_latitude,
        r.origin_longitude, r.destination_latitude, r.destination_longitude, r.ride_time,
        r.fare_price, r.currency_code, r.route_distance_m, r.requested_at, r.ride_preferences,
        r.stops, r.scheduled_for,
        SPLIT_PART(COALESCE(ru.name, ''), ' ', 1) AS rider_first_name
      FROM rides r LEFT JOIN users ru ON ru.clerk_id = r.user_id
      WHERE r.status = 'searching' AND r.driver_id IS NULL
        AND r.user_id <> ${clerkId}
        AND r.requested_at > NOW() - INTERVAL '5 minutes'
      ORDER BY r.requested_at ASC LIMIT 60;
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
    return Response.json({ data, online: true });
  } catch (error) {
    console.error("Driver ride queue failed:", describeError(error));
    return Response.json({ error: "Unable to load ride requests." }, { status: 500 });
  }
}
