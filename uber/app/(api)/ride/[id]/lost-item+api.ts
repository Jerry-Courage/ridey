import { shortPlace } from "@/lib/copilot";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { rideForParticipant } from "@/lib/server/ride-access";
import { draftLostItem } from "@/lib/server/rider-ai";
import { triageReport } from "@/lib/server/trip-help";

/** Lost items can be reported for this long after a trip. */
const REPORT_DAYS = 7;

/** The rider's latest lost-item report on this trip and the driver's answer. */
export async function GET(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const sql = getSql();
    const ride = await rideForParticipant(sql, rideId, clerkId);
    if (!ride || ride.role !== "rider")
      return Response.json({ error: "Ride not found." }, { status: 404 });
    const rows = await sql`
      SELECT id, details, created_at FROM ride_events
      WHERE ride_id = ${rideId} AND event_type = 'lost_item' AND actor_clerk_id = ${clerkId}
      ORDER BY created_at DESC LIMIT 1;
    `;
    return Response.json({ data: rows[0] ? { id: rows[0].id, ...rows[0].details } : null });
  } catch (error) {
    console.error("Lost item lookup failed:", describeError(error));
    return Response.json({ error: "Couldn't load your report." }, { status: 500 });
  }
}

/**
 * Lost item helper: the rider describes what they left; AI writes a polite
 * note for the driver, who sees it in their app and answers "found" or "not
 * here". The Ridey team gets a support report too.
 */
export async function POST(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const body = await request.json();
    const description =
      typeof body.description === "string"
        ? body.description
            .replace(/[\u0000-\u001f\u007f]+/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 400)
        : "";
    if (description.length < 3)
      return Response.json({ error: "Tell us what you left behind." }, { status: 400 });
    const sql = getSql();
    const ride = await rideForParticipant(sql, rideId, clerkId);
    if (!ride || ride.role !== "rider")
      return Response.json({ error: "Ride not found." }, { status: 404 });
    if (!ride.driver_id || !["completed", "in_progress"].includes(String(ride.status)))
      return Response.json(
        { error: "Lost items can be reported for trips you took with a driver." },
        { status: 409 },
      );
    const finished = ride.completed_at ? Date.parse(String(ride.completed_at)) : Date.now();
    if (Date.now() - finished > REPORT_DAYS * 86_400_000)
      return Response.json(
        { error: `This trip is over ${REPORT_DAYS} days old. Report it from Help instead.` },
        { status: 409 },
      );
    const recent = await sql`
      SELECT COUNT(*)::int AS count FROM ride_events
      WHERE ride_id = ${rideId} AND event_type = 'lost_item' AND actor_clerk_id = ${clerkId};
    `;
    if (Number(recent[0]?.count) >= 3)
      return Response.json(
        { error: "You've already reported items on this trip. We'll be in touch." },
        { status: 429 },
      );
    const trip = `from ${shortPlace(String(ride.origin_address))} to ${shortPlace(String(ride.destination_address))}`;
    const [draft, triage] = await Promise.all([
      draftLostItem(description, ride.driver_first_name ?? null, trip),
      triageReport("lost_item", description),
    ]);
    const details = {
      description,
      item: draft.item,
      message: draft.message,
      status: "open",
    };
    const rows = await sql`
      WITH lost AS (
        INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
        VALUES (${rideId}, ${clerkId}, 'lost_item', ${JSON.stringify(details)}::jsonb)
        RETURNING id
      ), report AS (
        INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
        VALUES (${rideId}, ${clerkId}, 'support_report', ${JSON.stringify({
          category: "lost_item",
          message: description,
          role: "rider",
          summary: triage.summary,
          urgency: triage.urgency,
        })}::jsonb)
        RETURNING id
      )
      SELECT lost.id FROM lost, report;
    `;
    return Response.json({ data: { id: rows[0].id, ...details } }, { status: 201 });
  } catch (error) {
    console.error("Lost item report failed:", describeError(error));
    return Response.json({ error: "Couldn't send that. Try again." }, { status: 500 });
  }
}
