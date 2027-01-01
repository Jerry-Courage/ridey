import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";

/**
 * The driver finished a stop on a multi-stop trip: move on to the next stop,
 * or to the drop-off after the last one. `done` is the stop number just
 * finished, so a double tap can't skip a stop.
 */
export async function POST(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const body = await request.json().catch(() => ({}));
    const done = Number(body.done);
    if (!Number.isInteger(done) || done < 1)
      return Response.json({ error: "Say which stop you finished." }, { status: 400 });
    const sql = getSql();
    const rows = await sql`
      WITH moved AS (
        UPDATE rides r SET current_stop = r.current_stop + 1
        FROM drivers d JOIN users u ON u.id = d.user_id
        WHERE r.ride_id = ${rideId} AND r.driver_id = d.id AND u.clerk_id = ${clerkId}
          AND r.status = 'in_progress'
          AND r.current_stop = ${done - 1}
          AND r.current_stop < jsonb_array_length(r.stops)
        RETURNING r.ride_id, r.current_stop
      ), audited AS (
        INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
        SELECT ride_id, ${clerkId}, 'stop_done', jsonb_build_object('stop', ${done}::int)
        FROM moved
        RETURNING ride_id
      )
      SELECT moved.* FROM moved JOIN audited USING (ride_id);
    `;
    if (!rows[0]) return Response.json({ error: "That stop is already done." }, { status: 409 });
    return Response.json({ data: rows[0] });
  } catch (error) {
    console.error("Stop update failed:", describeError(error));
    return Response.json({ error: "Couldn't update the stop. Try again." }, { status: 500 });
  }
}
