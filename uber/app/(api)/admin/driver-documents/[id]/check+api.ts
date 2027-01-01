import {
  authenticatedClerkUserId,
  forbiddenResponse,
  isRideyAdmin,
  unauthorizedResponse,
} from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { checkDocumentPhoto, type DocumentType } from "@/lib/server/document-check";
import { isDriverApplicationSelfReview } from "@/lib/server/driver-review";
import { readDriverDocumentBytes } from "@/lib/server/storage";

/** AI pre-check for reviewers. Advice only: the reviewer still approves or rejects. */
export async function POST(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  try {
    const sql = getSql();
    const rows = await sql`
      SELECT doc.object_key, doc.document_type, app.legal_first_name, app.legal_last_name,
        users.clerk_id
      FROM driver_documents doc
      JOIN driver_applications app ON app.id = doc.application_id
      JOIN users ON users.id = app.user_id
      WHERE doc.id = ${Number(id)} AND doc.upload_confirmed = TRUE AND doc.deleted_at IS NULL
      LIMIT 1;
    `;
    const doc = rows[0];
    if (!doc) return Response.json({ error: "Document not found." }, { status: 404 });
    if (isDriverApplicationSelfReview(clerkId, doc.clerk_id))
      return Response.json(
        { error: "You cannot review documents from your own driver application." },
        { status: 403 },
      );
    const file = await readDriverDocumentBytes(doc.object_key);
    if (!file)
      return Response.json({ error: "Private document storage is unavailable." }, { status: 503 });
    const check = await checkDocumentPhoto({
      bytes: file.bytes,
      contentType: file.contentType,
      documentType: doc.document_type as DocumentType,
      applicantName: `${doc.legal_first_name ?? ""} ${doc.legal_last_name ?? ""}`.trim(),
    });
    return Response.json({ data: check });
  } catch (error) {
    console.error("Admin document check failed:", describeError(error));
    return Response.json({ error: "The AI check didn't work this time." }, { status: 502 });
  }
}
