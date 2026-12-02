import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

export async function GET(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const sql = getSql();
    await sql`
      WITH timed_out AS (
        UPDATE rides SET status = 'expired'
        WHERE ride_id = ${rideId} AND user_id = ${clerkId}
          AND status = 'searching' AND driver_id IS NULL
          AND requested_at <= NOW() - INTERVAL '5 minutes'
        RETURNING ride_id
      ), recorded AS (
        INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
        SELECT ride_id, 'system', 'ride_expired' FROM timed_out
        RETURNING ride_id
      ) SELECT ride_id FROM recorded;
    `;
    const rides = await sql`
      SELECT r.ride_id, r.origin_address, r.destination_address,
        r.origin_latitude, r.origin_longitude, r.destination_latitude, r.destination_longitude,
        r.ride_time, r.fare_price, r.currency_code, r.route_distance_m, r.status,
        r.settlement_method, r.settlement_status, r.requested_at, r.accepted_at,
        r.arrived_at, r.started_at, r.completed_at, r.cancelled_at, r.created_at, r.user_id,
        r.ride_preferences,
        CASE WHEN d.id IS NULL THEN NULL ELSE jsonb_build_object(
          'id', d.id, 'first_name', d.first_name, 'last_name', d.last_name,
          'profile_image_url', d.profile_image_url, 'car_image_url', d.car_image_url,
          'car_seats', d.car_seats, 'rating', d.rating, 'vehicle_make', d.vehicle_make,
          'vehicle_model', d.vehicle_model, 'vehicle_color', d.vehicle_color,
          'license_plate', d.license_plate, 'latitude', loc.latitude, 'longitude', loc.longitude
        ) END AS driver
      FROM rides r LEFT JOIN drivers d ON d.id = r.driver_id
      LEFT JOIN users du ON du.id = d.user_id LEFT JOIN driver_locations loc ON loc.driver_id = d.id
      WHERE r.ride_id = ${rideId} AND (r.user_id = ${clerkId} OR du.clerk_id = ${clerkId}) LIMIT 1;
    `;
    if (!rides[0]) return Response.json({ error: "Ride not found." }, { status: 404 });
    return Response.json({ data: rides[0] });
  } catch (error) {
    console.error("Ride detail lookup failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to load this ride." }, { status: 500 });
  }
}
