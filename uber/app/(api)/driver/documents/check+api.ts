import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { checkDocumentPhoto, type DocumentType } from "@/lib/server/document-check";
import { readDriverDocumentBytes } from "@/lib/server/storage";

/** AI pre-check of a document the driver just uploaded, so they can fix problems before review. */
export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const { documentId } = await request.json();
    if (!Number.isInteger(Number(documentId)))
      return Response.json({ error: "Invalid document." }, { status: 400 });
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const rows = await sql`
      SELECT doc.object_key, doc.document_type, app.legal_first_name, app.legal_last_name
      FROM driver_documents doc
      JOIN driver_applications app ON app.id = doc.application_id
      WHERE doc.id = ${Number(documentId)} AND app.user_id = ${user.id}
        AND doc.upload_confirmed = TRUE AND doc.deleted_at IS NULL
      LIMIT 1;
    `;
    const doc = rows[0];
    if (!doc) return Response.json({ error: "Document not found." }, { status: 404 });
    const file = await readDriverDocumentBytes(doc.object_key);
    if (!file) return Response.json({ data: { checked: false, ok: true, issues: [] } });
    const check = await checkDocumentPhoto({
      bytes: file.bytes,
      contentType: file.contentType,
      documentType: doc.document_type as DocumentType,
      applicantName: `${doc.legal_first_name ?? ""} ${doc.legal_last_name ?? ""}`.trim(),
    });
    // The driver sees what to fix, not what the AI read.
    return Response.json({ data: { checked: check.checked, ok: check.ok, issues: check.issues } });
  } catch (error) {
    console.error("Driver document check failed:", describeError(error));
    return Response.json({ data: { checked: false, ok: true, issues: [] } });
  }
}
