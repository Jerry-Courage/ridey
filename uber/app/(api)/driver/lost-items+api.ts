import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";

/** Lost-item notes from riders on this driver's trips in the last week that still need an answer. */
export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const rows = await getSql()`
      SELECT e.id, e.ride_id, e.details->>'item' AS item, e.details->>'message' AS message,
        e.created_at, r.origin_address, r.destination_address,
        SPLIT_PART(COALESCE(ru.name, ''), ' ', 1) AS rider_first_name
      FROM ride_events e
      JOIN rides r ON r.ride_id = e.ride_id
      JOIN drivers d ON d.id = r.driver_id
      JOIN users u ON u.id = d.user_id
      LEFT JOIN users ru ON ru.clerk_id = r.user_id
      WHERE u.clerk_id = ${clerkId} AND e.event_type = 'lost_item'
        AND e.details->>'status' = 'open' AND e.created_at > NOW() - INTERVAL '7 days'
      ORDER BY e.created_at DESC LIMIT 10;
    `;
    return Response.json({ data: rows });
  } catch (error) {
    console.error("Driver lost items failed:", describeError(error));
    return Response.json({ error: "Couldn't load lost items." }, { status: 500 });
  }
}

/** The driver answers: they found it, or it isn't in the vehicle. */
export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const body = await request.json();
    const id = Number(body.id);
    const status = body.found === true ? "found" : body.found === false ? "not_found" : null;
    if (!Number.isInteger(id) || !status)
      return Response.json({ error: "Say whether you found it." }, { status: 400 });
    const rows = await getSql()`
      UPDATE ride_events e SET details = e.details || jsonb_build_object(
        'status', ${status}::text, 'answered_at', NOW()
      )
      FROM rides r, drivers d, users u
      WHERE e.id = ${id} AND e.event_type = 'lost_item' AND e.details->>'status' = 'open'
        AND r.ride_id = e.ride_id AND d.id = r.driver_id AND u.id = d.user_id
        AND u.clerk_id = ${clerkId}
      RETURNING e.id;
    `;
    if (!rows[0]) return Response.json({ error: "That's already answered." }, { status: 409 });
    return Response.json({ data: { id, status } });
  } catch (error) {
    console.error("Lost item answer failed:", describeError(error));
    return Response.json({ error: "Couldn't save your answer." }, { status: 500 });
  }
}
