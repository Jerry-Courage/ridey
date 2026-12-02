import {
  authenticatedClerkUserId,
  forbiddenResponse,
  isRideyAdmin,
  unauthorizedResponse,
} from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { isDriverApplicationSelfReview } from "@/lib/server/driver-review";
import { privateStorageReady, readDriverDocumentUrl } from "@/lib/server/storage";

export async function GET(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  if (!privateStorageReady())
    return Response.json({ error: "Private document storage is not configured." }, { status: 503 });
  try {
    const sql = getSql();
    const documents = await sql`
      SELECT doc.object_key, users.clerk_id
      FROM driver_documents doc
      JOIN driver_applications app ON app.id = doc.application_id
      JOIN users ON users.id = app.user_id
      WHERE doc.id = ${Number(id)} AND doc.upload_confirmed = TRUE AND doc.deleted_at IS NULL
      LIMIT 1;
    `;
    if (!documents[0]) return Response.json({ error: "Document not found." }, { status: 404 });
    if (isDriverApplicationSelfReview(clerkId, documents[0].clerk_id)) {
      return Response.json(
        { error: "You cannot review documents from your own driver application." },
        { status: 403 },
      );
    }
    const url = await readDriverDocumentUrl(documents[0].object_key, request.url);
    if (!url)
      return Response.json({ error: "Private document storage is unavailable." }, { status: 503 });
    return Response.json({ data: { url, expiresInSeconds: 180 } });
  } catch (error) {
    console.error("Admin document URL failed:", error instanceof Error ? error.name : "unknown");
    return Response.json(
      { error: "Unable to create a secure document review link." },
      { status: 500 },
    );
  }
}
