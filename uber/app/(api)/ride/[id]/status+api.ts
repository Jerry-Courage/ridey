import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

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
      updated = await sql`
        WITH changed AS (
          UPDATE rides SET status = 'cancelled', cancelled_at = NOW(), cancellation_reason = ${String(body.reason ?? "Cancelled by rider").slice(0, 500)}
          WHERE ride_id = ${rideId} AND user_id = ${clerkId} AND status IN ('requested', 'searching', 'accepted', 'driver_arriving')
          RETURNING ride_id, status
        ), audited AS (
          INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
          SELECT ride_id, ${clerkId}, 'cancelled' FROM changed
          RETURNING ride_id
        )
        SELECT changed.* FROM changed JOIN audited USING (ride_id);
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
        RETURNING r.ride_id, r.status
        ), audited AS (
          INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
          SELECT ride_id, ${clerkId}, ${nextStatus} FROM changed
          RETURNING ride_id
        )
        SELECT changed.* FROM changed JOIN audited USING (ride_id);
      `;
    }
    if (!updated[0])
      return Response.json(
        { error: "This ride can no longer move to that state." },
        { status: 409 },
      );
    return Response.json({ data: updated[0] });
  } catch (error) {
    console.error(
      "Ride status transition failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Unable to update this ride." }, { status: 500 });
  }
}
