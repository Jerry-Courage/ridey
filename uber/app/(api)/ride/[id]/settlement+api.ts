import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";

export async function POST(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const body = await request.json();
    const action = String(body.action ?? "");
    const sql = getSql();
    let updated;
    if (action === "report_paid" && ["cash", "mobile_money"].includes(String(body.method))) {
      updated = await sql`
        WITH changed AS (
          UPDATE rides SET settlement_method = ${body.method}, settlement_status = 'rider_reported'
          WHERE ride_id = ${rideId} AND user_id = ${clerkId} AND status = 'completed'
            AND settlement_status IN ('pending', 'disputed')
          RETURNING ride_id, settlement_method, settlement_status
        ), recorded AS (
          INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
          SELECT ride_id, ${clerkId}, ${action}, ${JSON.stringify({ method: body.method })}::jsonb
          FROM changed RETURNING ride_id
        )
        SELECT changed.* FROM changed JOIN recorded USING (ride_id);
      `;
    } else if (action === "confirm_paid") {
      // Drivers usually have the cash in hand before the rider opens the app again,
      // so they can confirm straight from 'pending' by naming the method.
      const method = ["cash", "mobile_money"].includes(String(body.method))
        ? String(body.method)
        : null;
      updated = await sql`
        WITH changed AS (
          UPDATE rides r SET settlement_status = 'driver_confirmed',
            settlement_method = COALESCE(${method}, r.settlement_method)
          FROM drivers d JOIN users u ON u.id = d.user_id
          WHERE r.ride_id = ${rideId} AND r.driver_id = d.id AND u.clerk_id = ${clerkId}
            AND r.status = 'completed'
            AND (r.settlement_status = 'rider_reported'
              OR (r.settlement_status IN ('pending', 'disputed') AND ${method}::text IS NOT NULL))
          RETURNING r.ride_id, r.settlement_method, r.settlement_status
        ), recorded AS (
          INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
          SELECT ride_id, ${clerkId}, ${action}, ${JSON.stringify({ method })}::jsonb
          FROM changed RETURNING ride_id
        )
        SELECT changed.* FROM changed JOIN recorded USING (ride_id);
      `;
    } else if (action === "dispute") {
      updated = await sql`
        WITH changed AS (
          UPDATE rides r SET settlement_status = 'disputed'
          WHERE r.ride_id = ${rideId} AND r.status = 'completed'
            AND r.settlement_status IN ('rider_reported', 'driver_confirmed')
            AND (r.user_id = ${clerkId} OR EXISTS (
              SELECT 1 FROM drivers d JOIN users u ON u.id = d.user_id
              WHERE d.id = r.driver_id AND u.clerk_id = ${clerkId}
            ))
          RETURNING r.ride_id, r.settlement_method, r.settlement_status
        ), recorded AS (
          INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
          SELECT ride_id, ${clerkId}, ${action} FROM changed RETURNING ride_id
        )
        SELECT changed.* FROM changed JOIN recorded USING (ride_id);
      `;
    } else {
      return Response.json(
        {
          error:
            "Choose cash or mobile money after the trip, then confirm receipt with the driver.",
        },
        { status: 400 },
      );
    }
    if (!updated[0])
      return Response.json(
        { error: "This ride is not ready for that settlement action." },
        { status: 409 },
      );
    return Response.json({ data: updated[0] });
  } catch (error) {
    console.error("Ride settlement update failed:", describeError(error));
    return Response.json({ error: "Unable to record this payment status." }, { status: 500 });
  }
}
