import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { expireStaleSearches } from "@/lib/server/ride-lifecycle";
import { runScheduler } from "@/lib/server/scheduler";

export async function GET(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const sql = getSql();
    await runScheduler(sql);
    await expireStaleSearches(sql, clerkId);
    const rides = await sql`
      SELECT r.ride_id, r.origin_address, r.destination_address,
        r.origin_latitude, r.origin_longitude, r.destination_latitude, r.destination_longitude,
        r.ride_time, r.fare_price, r.currency_code, r.route_distance_m, r.status,
        r.settlement_method, r.settlement_status, r.requested_at, r.accepted_at,
        r.arrived_at, r.started_at, r.completed_at, r.cancelled_at, r.cancellation_reason,
        r.created_at, r.user_id, r.ride_preferences, r.stops, r.current_stop, r.scheduled_for,
        r.schedule_id,
        SPLIT_PART(COALESCE(ru.name, ''), ' ', 1) AS rider_first_name,
        CASE WHEN d.id IS NULL THEN NULL ELSE jsonb_build_object(
          'id', d.id, 'first_name', d.first_name, 'last_name', d.last_name,
          'profile_image_url', d.profile_image_url, 'car_image_url', d.car_image_url,
          'car_seats', d.car_seats, 'rating', d.rating, 'vehicle_make', d.vehicle_make,
          'vehicle_model', d.vehicle_model, 'vehicle_color', d.vehicle_color,
          'license_plate', d.license_plate, 'latitude', loc.latitude, 'longitude', loc.longitude,
          'heading', loc.heading, 'location_updated_at', loc.updated_at
        ) END AS driver
      FROM rides r LEFT JOIN drivers d ON d.id = r.driver_id
      LEFT JOIN users du ON du.id = d.user_id LEFT JOIN driver_locations loc ON loc.driver_id = d.id
      LEFT JOIN users ru ON ru.clerk_id = r.user_id
      WHERE r.ride_id = ${rideId} AND (r.user_id = ${clerkId} OR du.clerk_id = ${clerkId}) LIMIT 1;
    `;
    if (!rides[0]) return Response.json({ error: "Ride not found." }, { status: 404 });
    return Response.json({ data: rides[0] });
  } catch (error) {
    console.error("Ride detail lookup failed:", describeError(error));
    return Response.json({ error: "Unable to load this ride." }, { status: 500 });
  }
}
