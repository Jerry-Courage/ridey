import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";

const driverTransitions: Record<
  string,
  { from: string[]; timestamp: "arrived_at" | "started_at" | "completed_at" }
> = {
  driver_arriving: { from: ["accepted"], timestamp: "arrived_at" },
  in_progress: { from: ["driver_arriving"], timestamp: "started_at" },
  completed: { from: ["in_progress"], timestamp: "completed_at" },
};

export async function PATCH(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const body = await request.json();
    const nextStatus = String(body.status ?? "");
    const sql = getSql();
    let updated;
    if (nextStatus === "cancelled") {
      // Accepting a ride takes the driver offline; a rider cancellation hands them
      // straight back to the request queue.
      updated = await sql`
        WITH changed AS (
          UPDATE rides SET status = 'cancelled', cancelled_at = NOW(), cancellation_reason = ${String(body.reason ?? "Cancelled by rider").slice(0, 500)}
          WHERE ride_id = ${rideId} AND user_id = ${clerkId} AND status IN ('requested', 'scheduled', 'searching', 'accepted', 'driver_arriving')
          RETURNING ride_id, status, driver_id
        ), driver_back_online AS (
          UPDATE drivers SET is_online = TRUE
          WHERE id = (SELECT driver_id FROM changed) AND is_suspended = FALSE
          RETURNING id
        ), audited AS (
          INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
          SELECT ride_id, ${clerkId}, 'cancelled' FROM changed
          RETURNING ride_id
        )
        SELECT changed.ride_id, changed.status FROM changed JOIN audited USING (ride_id);
      `;
    } else if (nextStatus === "released") {
      // The assigned driver can't make it before the trip starts: put the request back
      // in the queue for other drivers and keep this driver from seeing it again.
      updated = await sql`
        WITH released AS (
          UPDATE rides r SET status = 'searching', driver_id = NULL, accepted_at = NULL,
            arrived_at = NULL, requested_at = NOW()
          FROM drivers d JOIN users u ON u.id = d.user_id
          WHERE r.ride_id = ${rideId} AND r.driver_id = d.id AND u.clerk_id = ${clerkId}
            AND r.status IN ('accepted', 'driver_arriving')
          RETURNING r.ride_id, r.status, d.id AS released_driver_id
        ), declined AS (
          INSERT INTO ride_driver_declines(ride_id, driver_id)
          SELECT ride_id, released_driver_id FROM released
          ON CONFLICT DO NOTHING
          RETURNING ride_id
        ), driver_back_online AS (
          UPDATE drivers SET is_online = TRUE
          WHERE id = (SELECT released_driver_id FROM released) AND is_suspended = FALSE
          RETURNING id
        ), audited AS (
          INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
          SELECT ride_id, ${clerkId}, 'driver_released', ${JSON.stringify({ reason: String(body.reason ?? "").slice(0, 200) })}::jsonb
          FROM released
          RETURNING ride_id
        )
        SELECT released.ride_id, released.status FROM released JOIN audited USING (ride_id);
      `;
    } else {
      const transition = driverTransitions[nextStatus];
      if (!transition)
        return Response.json({ error: "Invalid ride state transition." }, { status: 400 });
      updated = await sql`
        WITH changed AS (
          UPDATE rides r SET status = ${nextStatus},
          arrived_at = CASE WHEN ${nextStatus} = 'driver_arriving' THEN NOW() ELSE r.arrived_at END,
          started_at = CASE WHEN ${nextStatus} = 'in_progress' THEN NOW() ELSE r.started_at END,
          completed_at = CASE WHEN ${nextStatus} = 'completed' THEN NOW() ELSE r.completed_at END
        FROM drivers d JOIN users u ON u.id = d.user_id
        WHERE r.ride_id = ${rideId} AND r.driver_id = d.id AND u.clerk_id = ${clerkId}
          AND r.status = ANY(${transition.from})
        RETURNING r.ride_id, r.status, r.driver_id
        ), driver_back_online AS (
          -- A finished trip returns the driver to the request queue automatically.
          UPDATE drivers SET is_online = TRUE
          WHERE id = (SELECT driver_id FROM changed WHERE status = 'completed')
            AND is_suspended = FALSE
          RETURNING id
        ), audited AS (
          INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
          SELECT ride_id, ${clerkId}, ${nextStatus} FROM changed
          RETURNING ride_id
        )
        SELECT changed.ride_id, changed.status FROM changed JOIN audited USING (ride_id);
      `;
    }
    if (!updated[0])
      return Response.json(
        { error: "This ride can no longer move to that state." },
        { status: 409 },
      );
    return Response.json({ data: updated[0] });
  } catch (error) {
    console.error("Ride status transition failed:", describeError(error));
    return Response.json({ error: "Unable to update this ride." }, { status: 500 });
  }
}
