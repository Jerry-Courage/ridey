import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { runScheduler } from "@/lib/server/scheduler";

const outdated = (error: unknown) =>
  !!error &&
  typeof error === "object" &&
  "code" in error &&
  ["42P01", "42703"].includes(String(error.code));

/** The rider's booked-ahead rides and repeat rides. */
export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const sql = getSql();
    await runScheduler(sql);
    const rides = await sql`
      SELECT ride_id, origin_address, destination_address, scheduled_for, schedule_id, fare_price,
        currency_code, ride_preferences->>'vehicleType' AS vehicle_type, stops
      FROM rides WHERE user_id = ${clerkId} AND status = 'scheduled'
      ORDER BY scheduled_for ASC LIMIT 20;
    `;
    const schedules = await sql`
      SELECT id, origin_address, destination_address, local_time, days, vehicle_type
      FROM ride_schedules WHERE clerk_id = ${clerkId} AND active = TRUE
      ORDER BY local_time ASC LIMIT 20;
    `;
    return Response.json({ data: { rides, schedules } });
  } catch (error) {
    if (outdated(error)) return Response.json({ data: { rides: [], schedules: [] } });
    console.error("Upcoming rides lookup failed:", describeError(error));
    return Response.json({ error: "Couldn't load your booked rides." }, { status: 500 });
  }
}

/** Stops a repeat ride, and cancels its trips that are already booked. */
export async function DELETE(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const id = Number(new URL(request.url).searchParams.get("schedule"));
  if (!Number.isInteger(id))
    return Response.json({ error: "Pick a repeat ride." }, { status: 400 });
  try {
    const sql = getSql();
    const rows = await sql`
      WITH stopped AS (
        UPDATE ride_schedules SET active = FALSE
        WHERE id = ${id} AND clerk_id = ${clerkId} AND active = TRUE
        RETURNING id
      ), cancelled AS (
        UPDATE rides SET status = 'cancelled', cancelled_at = NOW(),
          cancellation_reason = 'Repeat ride stopped by rider'
        WHERE schedule_id IN (SELECT id FROM stopped) AND user_id = ${clerkId} AND status = 'scheduled'
        RETURNING ride_id
      )
      SELECT (SELECT COUNT(*) FROM stopped)::int AS stopped, (SELECT COUNT(*) FROM cancelled)::int AS cancelled;
    `;
    if (!rows[0]?.stopped)
      return Response.json({ error: "That repeat ride is already stopped." }, { status: 409 });
    return Response.json({ data: rows[0] });
  } catch (error) {
    console.error("Stopping a repeat ride failed:", describeError(error));
    return Response.json({ error: "Couldn't stop that repeat ride." }, { status: 500 });
  }
}
