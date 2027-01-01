import type { getSql } from "@/lib/server/db";

type Sql = ReturnType<typeof getSql>;

/* eslint-disable @typescript-eslint/no-explicit-any -- database rows are untyped */
/** The ride with its driver, if this person is its rider or its driver. */
export type ParticipantRide = Record<string, any> & { role: "rider" | "driver" };

export async function rideForParticipant(
  sql: Sql,
  rideId: number,
  clerkId: string,
): Promise<ParticipantRide | null> {
  const rows = await sql`
    SELECT r.ride_id, r.status, r.origin_address, r.destination_address,
      r.origin_latitude, r.origin_longitude, r.destination_latitude, r.destination_longitude,
      r.fare_price, r.currency_code, r.user_id, r.ride_time, r.route_distance_m, r.stops,
      r.current_stop, r.pricing, r.requested_at, r.started_at, r.completed_at, r.scheduled_for,
      r.driver_id,
      d.first_name AS driver_first_name, d.vehicle_make, d.vehicle_model, d.vehicle_color,
      d.license_plate, loc.latitude AS driver_latitude, loc.longitude AS driver_longitude,
      du.clerk_id AS driver_clerk_id
    FROM rides r
    LEFT JOIN drivers d ON d.id = r.driver_id
    LEFT JOIN users du ON du.id = d.user_id
    LEFT JOIN driver_locations loc ON loc.driver_id = d.id
    WHERE r.ride_id = ${rideId} AND (r.user_id = ${clerkId} OR du.clerk_id = ${clerkId})
    LIMIT 1;
  `;
  const ride = rows[0] as Record<string, any> | undefined;
  if (!ride) return null;
  return Object.assign(ride, { role: ride.user_id === clerkId ? "rider" : "driver" } as const);
}
