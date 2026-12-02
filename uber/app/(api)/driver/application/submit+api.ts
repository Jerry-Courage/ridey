import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

const requiredDocuments = [
  "identity",
  "license",
  "registration",
] as const;

export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const apps =
      await sql`SELECT id, status, license_expiry FROM driver_applications WHERE user_id = ${user.id} LIMIT 1`;
    const application = apps[0];
    if (!application)
      return Response.json(
        { error: "Save your driver details before submitting." },
        { status: 409 },
      );
    if (!["draft", "needs_changes", "rejected"].includes(application.status)) {
      return Response.json(
        { error: "This application is already being reviewed." },
        { status: 409 },
      );
    }
    if (
      new Date(application.license_expiry).getTime() <
      new Date(new Date().toISOString().slice(0, 10)).getTime()
    ) {
      return Response.json(
        { error: "Your driving licence has expired. Update the expiry date before submitting." },
        { status: 400 },
      );
    }
    const docs = await sql`
      SELECT document_type, status, upload_confirmed, expires_on FROM driver_documents
      WHERE application_id = ${application.id} AND deleted_at IS NULL
      ORDER BY uploaded_at DESC, id DESC
    `;
    const latest = new Map<string, (typeof docs)[number]>();
    for (const doc of docs) if (!latest.has(doc.document_type)) latest.set(doc.document_type, doc);
    const missing = requiredDocuments.filter((type) => {
      const doc = latest.get(type);
      return (
        !doc ||
        !doc.upload_confirmed ||
        doc.status === "rejected" ||
        (type === "registration" &&
          (!doc.expires_on ||
            String(doc.expires_on).slice(0, 10) < new Date().toISOString().slice(0, 10)))
      );
    });
    if (missing.length) {
      return Response.json(
        { error: `Upload each required document before submitting: ${missing.join(", ")}.` },
        { status: 400 },
      );
    }

    const updated = await sql`
      WITH changed AS (
        UPDATE driver_applications SET status = 'submitted', submitted_at = NOW(),
          updated_at = NOW(), review_reason = NULL
        WHERE id = ${application.id} AND status IN ('draft', 'needs_changes', 'rejected')
        RETURNING id, status, submitted_at
      ), recorded AS (
        INSERT INTO driver_application_reviews(application_id, actor_clerk_id, action, reason)
        SELECT id, ${clerkId}, 'submitted', 'Applicant submitted the driver application.'
        FROM changed RETURNING application_id
      )
      SELECT changed.* FROM changed JOIN recorded ON recorded.application_id = changed.id;
    `;
    if (!updated[0])
      return Response.json(
        { error: "This application has already been submitted for review." },
        { status: 409 },
      );
    return Response.json({ data: updated[0] }, { status: 200 });
  } catch (error) {
    console.error(
      "Driver application submit failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Unable to submit the driver application." }, { status: 500 });
  }
}
