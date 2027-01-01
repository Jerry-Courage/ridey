import { getSql } from "@/lib/server/db";

type Sql = ReturnType<typeof getSql>;

/**
 * Expires a rider's searching requests that no driver took within 5 minutes
 * (the same window the driver queue and accept route use).
 *
 * Requests used to expire only while the rider kept the tracking screen open.
 * A request left behind blocked new bookings, because a rider can only have one
 * active ride, so run this before reading or creating the rider's rides.
 */
export async function expireStaleSearches(sql: Sql, clerkId: string) {
  await sql`
    WITH timed_out AS (
      UPDATE rides SET status = 'expired'
      WHERE user_id = ${clerkId} AND status = 'searching' AND driver_id IS NULL
        AND requested_at <= NOW() - INTERVAL '5 minutes'
      RETURNING ride_id
    )
    INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
    SELECT ride_id, 'system', 'ride_expired' FROM timed_out;
  `;
}
