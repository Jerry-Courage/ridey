import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { rideForParticipant } from "@/lib/server/ride-access";

const REASONS = ["stopped", "off_route", "long_trip"];
const REASON_TEXT: Record<string, string> = {
  stopped: "the car stopped for several minutes",
  off_route: "the car headed away from the drop-off",
  long_trip: "the trip ran far longer than expected",
};

/**
 * Safety check-in answers. "ok" is logged; "no_reply" (the rider didn't answer
 * in time) and "help" file an urgent report for the Ridey team with the car's
 * last position.
 */
export async function POST(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const body = await request.json();
    const answer = ["ok", "no_reply", "help"].includes(body.answer) ? String(body.answer) : null;
    const reason = REASONS.includes(body.reason) ? String(body.reason) : null;
    if (!answer || !reason) return Response.json({ error: "Invalid check-in." }, { status: 400 });
    const sql = getSql();
    const ride = await rideForParticipant(sql, rideId, clerkId);
    if (!ride || ride.role !== "rider")
      return Response.json({ error: "Ride not found." }, { status: 404 });
    const recent = await sql`
      SELECT COUNT(*)::int AS count FROM ride_events
      WHERE ride_id = ${rideId} AND event_type = 'safety_check_in'
        AND created_at > NOW() - INTERVAL '10 minutes';
    `;
    if (Number(recent[0]?.count) >= 4) return Response.json({ data: { logged: false } });
    const position =
      ride.driver_latitude != null
        ? { latitude: Number(ride.driver_latitude), longitude: Number(ride.driver_longitude) }
        : null;
    await sql`
      INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
      VALUES (${rideId}, ${clerkId}, 'safety_check_in', ${JSON.stringify({ answer, reason, position })}::jsonb);
    `;
    if (answer !== "ok") {
      const message =
        answer === "help"
          ? `Rider asked for help during a safety check-in after ${REASON_TEXT[reason]}.`
          : `Rider didn't answer a safety check-in after ${REASON_TEXT[reason]}.`;
      await sql`
        INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
        VALUES (${rideId}, 'system', 'support_report', ${JSON.stringify({
          category: "safety",
          message,
          role: "rider",
          summary: message,
          urgency: "high",
          position,
          automatic: true,
        })}::jsonb);
      `;
    }
    return Response.json({ data: { logged: true } });
  } catch (error) {
    console.error("Safety check-in failed:", describeError(error));
    return Response.json({ error: "Couldn't send that." }, { status: 500 });
  }
}
