import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { getRequiredDriverDocumentIssue } from "@/lib/server/document-expiry";
import { normalizeDriverHeading } from "@/lib/server/heading";

export async function PATCH(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const body = await request.json();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const heading = normalizeDriverHeading(body.heading);
    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return Response.json({ error: "A valid driver location is required." }, { status: 400 });
    }
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const drivers = await sql`
      SELECT d.id FROM drivers d JOIN driver_applications app ON app.user_id = d.user_id
      WHERE d.user_id = ${user.id} AND d.is_suspended = FALSE AND app.status = 'approved'
        AND (d.is_online = TRUE OR EXISTS (
          SELECT 1 FROM rides active_ride
          WHERE active_ride.driver_id = d.id
            AND active_ride.status IN ('accepted', 'driver_arriving', 'in_progress')
        ))
      LIMIT 1;
    `;
    if (!drivers[0])
      return Response.json(
        { error: "You must be approved and available on an active ride to update your location." },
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
          error: `Your ${blockedDocument} document needs renewal or review. You are now offline.`,
          code: "DRIVER_DOCUMENTS_BLOCKED",
        },
        { status: 403 },
      );
    }
    await sql`
      INSERT INTO driver_locations(driver_id, latitude, longitude, heading, updated_at)
      VALUES (${drivers[0].id}, ${latitude}, ${longitude}, ${heading}, NOW())
      ON CONFLICT (driver_id) DO UPDATE SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
        heading = EXCLUDED.heading, updated_at = NOW();
    `;
    return Response.json({ data: { updated: true } });
  } catch (error) {
    console.error(
      "Driver location update failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Unable to update your location." }, { status: 500 });
  }
}
