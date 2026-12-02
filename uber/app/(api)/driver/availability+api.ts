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
    const online = body.online === true;
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const heading = normalizeDriverHeading(body.heading);
    if (
      online &&
      (!Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180)
    ) {
      return Response.json(
        { error: "A valid current location is required to go online." },
        { status: 400 },
      );
    }
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const rows = await sql`
      SELECT d.id, d.is_suspended, app.status AS application_status
      FROM drivers d JOIN driver_applications app ON app.user_id = d.user_id
      WHERE d.user_id = ${user.id} LIMIT 1;
    `;
    const driver = rows[0];
    if (!driver)
      return Response.json(
        {
          error: "Complete and receive approval for your driver application first.",
          code: "DRIVER_NOT_APPROVED",
        },
        { status: 403 },
      );
    if (!online) {
      const updated =
        await sql`UPDATE drivers SET is_online = FALSE WHERE id = ${driver.id} RETURNING is_online`;
      return Response.json({ data: { online: updated[0]?.is_online === true } });
    }
    if (driver.application_status !== "approved" || driver.is_suspended) {
      await sql`UPDATE drivers SET is_online = FALSE WHERE id = ${driver.id}`;
      return Response.json(
        { error: "Only approved, active drivers can go online.", code: driver.application_status },
        { status: 403 },
      );
    }
    const activeRides = await sql`
      SELECT ride_id FROM rides
      WHERE driver_id = ${driver.id}
        AND status IN ('accepted', 'driver_arriving', 'in_progress')
      LIMIT 1;
    `;
    if (activeRides[0]) {
      await sql`UPDATE drivers SET is_online = FALSE WHERE id = ${driver.id}`;
      return Response.json(
        {
          error: "Finish your active ride before going online for new requests.",
          code: "DRIVER_HAS_ACTIVE_RIDE",
        },
        { status: 409 },
      );
    }
    {
      const docs = await sql`
        SELECT doc.document_type, doc.status, doc.upload_confirmed, doc.expires_on, app.license_expiry FROM driver_documents doc
        JOIN driver_applications app ON app.id = doc.application_id
        WHERE app.user_id = ${user.id} AND doc.deleted_at IS NULL
          AND doc.document_type IN ('identity','license','registration')
        ORDER BY doc.uploaded_at DESC, doc.id DESC;
      `;
      const outOfDate = getRequiredDriverDocumentIssue(docs);
      if (outOfDate) {
        await sql`UPDATE drivers SET is_online = FALSE WHERE id = ${driver.id}`;
        return Response.json(
          {
            error: `Your ${outOfDate} document needs renewal and review before you can go online.`,
          },
          { status: 403 },
        );
      }
      await sql`
        INSERT INTO driver_locations(driver_id, latitude, longitude, heading, updated_at)
        VALUES (${driver.id}, ${latitude}, ${longitude}, ${heading}, NOW())
        ON CONFLICT (driver_id) DO UPDATE SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
          heading = EXCLUDED.heading, updated_at = NOW();
      `;
    }
    const updated =
      await sql`UPDATE drivers SET is_online = ${online} WHERE id = ${driver.id} RETURNING is_online`;
    return Response.json({ data: { online: updated[0]?.is_online === true } });
  } catch (error) {
    console.error(
      "Driver availability update failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Unable to update driver availability." }, { status: 500 });
  }
}
