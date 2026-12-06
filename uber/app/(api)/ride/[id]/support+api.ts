import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { rideForParticipant } from "@/lib/server/ride-access";
import { SUPPORT_CATEGORIES, triageReport, type SupportCategory } from "@/lib/server/trip-help";

/** A rider or driver reports a problem with a trip; AI writes a summary and urgency for the team. */
export async function POST(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const body = await request.json();
    const category = SUPPORT_CATEGORIES.includes(body.category)
      ? (body.category as SupportCategory)
      : null;
    const message =
      typeof body.message === "string"
        ? body.message
            .replace(/[\u0000-\u001f\u007f]+/g, " ")
            .trim()
            .slice(0, 1500)
        : "";
    if (!category || message.length < 5)
      return Response.json(
        { error: "Pick what happened and tell us a little more." },
        { status: 400 },
      );
    const sql = getSql();
    const ride = await rideForParticipant(sql, rideId, clerkId);
    if (!ride) return Response.json({ error: "Ride not found." }, { status: 404 });
    const recent = await sql`
      SELECT COUNT(*)::int AS count FROM ride_events
      WHERE actor_clerk_id = ${clerkId} AND event_type = 'support_report'
        AND created_at > NOW() - INTERVAL '1 hour';
    `;
    if (Number(recent[0]?.count) >= 5)
      return Response.json(
        { error: "You've sent several reports. We'll be in touch soon." },
        { status: 429 },
      );
    const triage = await triageReport(category, message);
    const rows = await sql`
      INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
      VALUES (${rideId}, ${clerkId}, 'support_report', ${JSON.stringify({
        category,
        message,
        role: ride.role,
        summary: triage.summary,
        urgency: triage.urgency,
      })}::jsonb)
      RETURNING id, created_at;
    `;
    return Response.json({ data: { id: rows[0].id, urgency: triage.urgency } }, { status: 201 });
  } catch (error) {
    console.error("Support report failed:", describeError(error));
    return Response.json({ error: "Couldn't send your report. Try again." }, { status: 500 });
  }
}
