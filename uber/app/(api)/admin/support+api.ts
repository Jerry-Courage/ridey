import {
  authenticatedClerkUserId,
  forbiddenResponse,
  isRideyAdmin,
  unauthorizedResponse,
} from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";

/** Open and recently resolved support reports, most urgent first. */
export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  try {
    const sql = getSql();
    const rows = await sql`
      SELECT report.id, report.ride_id, report.details, report.created_at,
        r.origin_address, r.destination_address, r.status AS ride_status,
        resolved.created_at AS resolved_at, resolved.details->>'note' AS resolution_note
      FROM ride_events report
      JOIN rides r ON r.ride_id = report.ride_id
      LEFT JOIN LATERAL (
        SELECT created_at, details FROM ride_events done
        WHERE done.event_type = 'support_resolved'
          AND (done.details->>'reportId')::bigint = report.id
        ORDER BY created_at DESC LIMIT 1
      ) resolved ON TRUE
      WHERE report.event_type = 'support_report'
        AND report.created_at > NOW() - INTERVAL '30 days'
      ORDER BY (resolved.created_at IS NOT NULL),
        CASE report.details->>'urgency' WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
        report.created_at DESC
      LIMIT 200;
    `;
    return Response.json({ data: rows });
  } catch (error) {
    console.error("Support queue failed:", describeError(error));
    return Response.json({ error: "Couldn't load support reports." }, { status: 500 });
  }
}

/** Marks a report resolved, keeping the original report unchanged. */
export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  try {
    const body = await request.json();
    const reportId = Number(body.reportId);
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
    if (!Number.isInteger(reportId))
      return Response.json({ error: "Invalid report." }, { status: 400 });
    const sql = getSql();
    const rows = await sql`
      INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
      SELECT ride_id, ${clerkId}, 'support_resolved', ${JSON.stringify({ reportId, note })}::jsonb
      FROM ride_events WHERE id = ${reportId} AND event_type = 'support_report'
      RETURNING id;
    `;
    if (!rows[0]) return Response.json({ error: "Report not found." }, { status: 404 });
    return Response.json({ data: { resolved: true } });
  } catch (error) {
    console.error("Support resolve failed:", describeError(error));
    return Response.json({ error: "Couldn't update the report." }, { status: 500 });
  }
}
