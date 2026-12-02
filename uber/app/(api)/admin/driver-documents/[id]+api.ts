import {
  authenticatedClerkUserId,
  forbiddenResponse,
  isRideyAdmin,
  unauthorizedResponse,
} from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { isDriverApplicationSelfReview } from "@/lib/server/driver-review";

export async function PATCH(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  try {
    const body = await request.json();
    const action =
      body.action === "approve" ? "approved" : body.action === "reject" ? "rejected" : null;
    const reason = String(body.reason ?? "").trim();
    if (!action || (action === "rejected" && reason.length < 5)) {
      return Response.json(
        { error: "Choose approve or reject; rejected files need a reason." },
        { status: 400 },
      );
    }
    const sql = getSql();
    const owners = await sql`
      SELECT users.clerk_id
      FROM driver_documents doc
      JOIN driver_applications app ON app.id = doc.application_id
      JOIN users ON users.id = app.user_id
      WHERE doc.id = ${Number(id)} AND doc.deleted_at IS NULL
      LIMIT 1;
    `;
    if (owners[0] && isDriverApplicationSelfReview(clerkId, owners[0].clerk_id)) {
      return Response.json(
        { error: "You cannot review documents from your own driver application." },
        { status: 403 },
      );
    }
    const rows = await sql`
      WITH changed AS (
        UPDATE driver_documents SET status = ${action}, reviewer_clerk_id = ${clerkId},
          review_reason = ${action === "rejected" ? reason : null}, reviewed_at = NOW()
        WHERE id = ${Number(id)} AND upload_confirmed = TRUE AND deleted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM driver_documents newer
            WHERE newer.application_id = driver_documents.application_id
              AND newer.document_type = driver_documents.document_type
              AND newer.deleted_at IS NULL
              AND (newer.uploaded_at, newer.id) > (driver_documents.uploaded_at, driver_documents.id)
          )
        RETURNING id, application_id, document_type, status
      ), recorded AS (
        INSERT INTO driver_document_reviews(document_id, reviewer_clerk_id, action, reason)
        SELECT id, ${clerkId}, ${action}, ${action === "rejected" ? reason : null}
        FROM changed RETURNING document_id
      ), app_updated AS (
        UPDATE driver_applications SET status = 'needs_changes', review_reason = ${reason},
          reviewer_clerk_id = ${clerkId}, reviewed_at = NOW(), updated_at = NOW()
        WHERE id = (SELECT application_id FROM changed) AND ${action === "rejected"}
        RETURNING id, user_id
      ), driver_offline AS (
        UPDATE drivers SET is_online = FALSE
        WHERE user_id IN (SELECT user_id FROM app_updated)
        RETURNING id
      )
      SELECT changed.* FROM changed
      JOIN recorded ON recorded.document_id = changed.id
      CROSS JOIN (SELECT COUNT(*) FROM driver_offline) AS side_effects;
    `;
    const document = rows[0];
    if (!document) return Response.json({ error: "Uploaded document not found." }, { status: 404 });
    return Response.json({ data: document });
  } catch (error) {
    console.error(
      "Admin document decision failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Unable to save the document review." }, { status: 500 });
  }
}
