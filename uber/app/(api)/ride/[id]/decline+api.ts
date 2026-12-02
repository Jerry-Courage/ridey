import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { getRequiredDriverDocumentIssue } from "@/lib/server/document-expiry";

export async function POST(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const drivers =
      await sql`SELECT d.id FROM drivers d JOIN driver_applications app ON app.user_id = d.user_id WHERE d.user_id = ${user.id} AND d.is_online = TRUE AND d.is_suspended = FALSE AND app.status = 'approved' LIMIT 1`;
    if (!drivers[0])
      return Response.json(
        { error: "Only an approved, online driver can decline a request." },
        { status: 403 },
      );
    const docs = await sql`
      SELECT doc.document_type, doc.status, doc.expires_on, doc.upload_confirmed, app.license_expiry
      FROM driver_documents doc JOIN driver_applications app ON app.id = doc.application_id
      WHERE app.user_id = ${user.id} AND doc.deleted_at IS NULL
        AND doc.document_type IN ('identity','license','registration')
        ORDER BY doc.uploaded_at DESC, doc.id DESC;
    `;
    const blockedDocument = getRequiredDriverDocumentIssue(docs);
    if (blockedDocument) {
      await sql`UPDATE drivers SET is_online = FALSE WHERE id = ${drivers[0].id}`;
      return Response.json(
        {
          error: `Your ${blockedDocument} document needs renewal or review before receiving requests.`,
          code: "DRIVER_DOCUMENTS_BLOCKED",
        },
        { status: 403 },
      );
    }
    const declined = await sql`
      WITH available AS (
        SELECT r.ride_id FROM rides r
        WHERE r.ride_id = ${rideId} AND r.status = 'searching' AND r.driver_id IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM ride_driver_declines old
            WHERE old.ride_id = r.ride_id AND old.driver_id = ${drivers[0].id}
          )
        FOR UPDATE OF r
      ), recorded AS (
        INSERT INTO ride_driver_declines(ride_id, driver_id)
        SELECT ride_id, ${drivers[0].id} FROM available
        ON CONFLICT DO NOTHING
        RETURNING ride_id
      ), audited AS (
        INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
        SELECT ride_id, ${clerkId}, 'ride_declined' FROM recorded
        RETURNING ride_id
      )
      SELECT ride_id FROM recorded JOIN audited USING (ride_id);
    `;
    if (!declined[0])
      return Response.json({ error: "This request is no longer available." }, { status: 409 });
    return Response.json({ data: { declined: true } });
  } catch (error) {
    console.error("Ride decline failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to decline the request." }, { status: 500 });
  }
}
