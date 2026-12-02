import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import {
  createDriverDocumentUploadUrl,
  makeDriverDocumentKey,
  privateStorageReady,
} from "@/lib/server/storage";

const allowedTypes: Record<string, string[]> = {
  identity: ["image/jpeg", "image/png", "application/pdf"],
  license: ["image/jpeg", "image/png", "application/pdf"],
  registration: ["image/jpeg", "image/png", "application/pdf"],
};

export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!privateStorageReady()) {
    return Response.json(
      { error: "Private document storage is unavailable. Configure R2 for production uploads." },
      { status: 503 },
    );
  }
  try {
    const body = await request.json();
    const documentType = String(body.documentType ?? "");
    const fileName = String(body.fileName ?? "").slice(0, 255);
    const contentType = String(body.contentType ?? "").toLowerCase();
    const fileSize = Number(body.fileSize);
    const expiresOn =
      body.expiresOn == null || String(body.expiresOn).trim() === ""
        ? null
        : String(body.expiresOn).trim();
    if (
      !allowedTypes[documentType] ||
      !allowedTypes[documentType].includes(contentType) ||
      !/\.(pdf|png|jpe?g)$/i.test(fileName) ||
      !Number.isInteger(fileSize) ||
      fileSize < 1 ||
      fileSize > 15_000_000
    ) {
      return Response.json(
        { error: "Choose a PDF, JPG, or PNG document smaller than 15 MB." },
        { status: 400 },
      );
    }
    if (documentType === "registration") {
      const date = expiresOn ? new Date(`${expiresOn}T00:00:00.000Z`) : null;
      if (
        !date ||
        !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn!) ||
        Number.isNaN(date.valueOf()) ||
        date.toISOString().slice(0, 10) !== expiresOn ||
        expiresOn! < new Date().toISOString().slice(0, 10)
      ) {
        return Response.json(
          { error: "Enter the current expiry date shown on this document." },
          { status: 400 },
        );
      }
    }

    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const apps =
      await sql`SELECT id, status FROM driver_applications WHERE user_id = ${user.id} LIMIT 1`;
    const application = apps[0];
    if (
      !application ||
      !["draft", "needs_changes", "rejected", "approved"].includes(application.status)
    ) {
      return Response.json(
        { error: "Save your editable driver application before uploading documents." },
        { status: 409 },
      );
    }

    const objectKey = makeDriverDocumentKey(clerkId, documentType, fileName);
    const signedUpload = await createDriverDocumentUploadUrl(
      objectKey,
      contentType,
      request.url,
      fileSize,
    );
    if (!signedUpload)
      return Response.json({ error: "Private document storage is unavailable." }, { status: 503 });
    const rows = await sql`
      INSERT INTO driver_documents(application_id, document_type, object_key, original_file_name, content_type, file_size_bytes, expires_on, upload_confirmed, status)
      VALUES (${application.id}, ${documentType}, ${objectKey}, ${fileName}, ${contentType}, ${fileSize}, ${expiresOn}, FALSE, 'pending')
      RETURNING id;
    `;
    if (application.status === "approved") {
      // Any document replacement suspends dispatch until an authorized reviewer approves it.
      await sql.transaction((tx) => [
        tx`UPDATE driver_documents SET status = 'pending', reviewer_clerk_id = NULL, review_reason = NULL, reviewed_at = NULL
          WHERE application_id = ${application.id} AND document_type = ${documentType} AND id <> ${rows[0].id} AND deleted_at IS NULL`,
        tx`UPDATE drivers SET is_online = FALSE WHERE user_id = ${user.id}`,
      ]);
    }
    return Response.json(
      {
        data: {
          documentId: rows[0].id,
          uploadUrl: signedUpload.url,
          headers: { "Content-Type": contentType },
          expiresInSeconds: signedUpload.expiresInSeconds,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error(
      "Driver document upload URL failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Unable to prepare this document upload." }, { status: 500 });
  }
}
