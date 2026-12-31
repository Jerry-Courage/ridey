import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { expireStaleSearches } from "@/lib/server/ride-lifecycle";
import { runScheduler } from "@/lib/server/scheduler";

export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const sql = getSql();
    await runScheduler(sql);
    await expireStaleSearches(sql, clerkId);
    const rides = await sql`
      SELECT r.ride_id, r.origin_address, r.destination_address, r.origin_latitude,
        r.origin_longitude, r.destination_latitude, r.destination_longitude, r.ride_time,
        r.fare_price, r.currency_code, r.status, r.settlement_method, r.settlement_status,
        r.user_id, r.requested_at, r.created_at, r.completed_at, r.stops, r.scheduled_for,
        r.schedule_id,
        CASE WHEN d.id IS NULL THEN NULL ELSE jsonb_build_object(
          'first_name', d.first_name, 'last_name', d.last_name, 'car_seats', d.car_seats
        ) END AS driver
      FROM rides r
      LEFT JOIN drivers d ON d.id = r.driver_id
      LEFT JOIN users du ON du.id = d.user_id
      WHERE r.user_id = ${clerkId} OR du.clerk_id = ${clerkId}
      ORDER BY r.created_at DESC LIMIT 100;
    `;
    return Response.json({ data: rides });
  } catch (error) {
    console.error("Ride history lookup failed:", describeError(error));
    return Response.json({ error: "Unable to load your ride history." }, { status: 500 });
  }
}
