import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { inspectDriverDocument, privateStorageReady } from "@/lib/server/storage";

export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!privateStorageReady())
    return Response.json({ error: "Private document storage is not configured." }, { status: 503 });
  try {
    const { documentId } = await request.json();
    if (!Number.isInteger(Number(documentId)))
      return Response.json({ error: "Invalid document upload." }, { status: 400 });
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const rows = await sql`
      SELECT doc.id, doc.object_key, doc.file_size_bytes, doc.content_type
      FROM driver_documents doc
      JOIN driver_applications app ON app.id = doc.application_id
      WHERE doc.id = ${Number(documentId)} AND app.user_id = ${user.id}
        AND doc.deleted_at IS NULL AND app.status IN ('draft', 'needs_changes', 'rejected', 'approved')
      LIMIT 1;
    `;
    const doc = rows[0];
    if (!doc)
      return Response.json(
        { error: "This document upload is not associated with your editable application." },
        { status: 404 },
      );
    const file = await inspectDriverDocument(doc.object_key);
    if (
      !file ||
      file.size !== Number(doc.file_size_bytes) ||
      file.contentType !== doc.content_type
    ) {
      return Response.json(
        { error: "The uploaded file could not be verified. Please upload it again." },
        { status: 400 },
      );
    }
    await sql`UPDATE driver_documents SET upload_confirmed = TRUE, uploaded_at = NOW() WHERE id = ${doc.id}`;
    return Response.json({ data: { documentId: doc.id, uploaded: true } });
  } catch (error) {
    console.error(
      "Driver document completion failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Unable to verify the document upload." }, { status: 500 });
  }
}
