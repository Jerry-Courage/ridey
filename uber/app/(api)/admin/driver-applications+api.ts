import {
  authenticatedClerkUserId,
  forbiddenResponse,
  isRideyAdmin,
  unauthorizedResponse,
} from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { getRequiredDriverDocumentIssue } from "@/lib/server/document-expiry";
import {
  canReviewDriverApplication,
  isDriverApplicationSelfReview,
} from "@/lib/server/driver-review";

export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  try {
    const sql = getSql();
    const applications = await sql`
      SELECT app.id, app.country_code, app.legal_first_name, app.legal_last_name, app.date_of_birth,
        app.address, app.license_number, app.license_expiry, app.vehicle_type, app.vehicle_make, app.vehicle_model,
        app.vehicle_year, app.vehicle_color, app.license_plate, app.vehicle_seats, app.status,
        app.review_reason, app.submitted_at, app.created_at, users.name AS account_name,
        users.email, users.clerk_id AS applicant_clerk_id
      FROM driver_applications app JOIN users ON users.id = app.user_id
      WHERE app.status IN ('submitted', 'in_review', 'needs_changes', 'approved', 'rejected')
        AND users.clerk_id <> ${clerkId}
      ORDER BY CASE app.status WHEN 'submitted' THEN 0 WHEN 'in_review' THEN 1 ELSE 2 END, app.submitted_at ASC NULLS LAST;
    `;
    const applicationIds = applications.map((application) => Number(application.id));
    const documents = applications.length
      ? await sql`
      SELECT doc.id, doc.application_id, doc.document_type, doc.original_file_name,
        doc.content_type, doc.file_size_bytes, doc.expires_on, doc.status,
        doc.review_reason, doc.upload_confirmed, doc.uploaded_at, doc.reviewed_at
      FROM driver_documents doc
      WHERE doc.application_id = ANY(${applicationIds}::bigint[])
        AND doc.deleted_at IS NULL
      ORDER BY doc.application_id, doc.document_type, doc.uploaded_at DESC, doc.id DESC;
    `
      : [];
    return Response.json({ data: applications, documents });
  } catch (error) {
    console.error("Admin driver queue failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to load the driver review queue." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  if (!isRideyAdmin(clerkId)) return forbiddenResponse();
  try {
    const body = await request.json();
    const applicationId = Number(body.applicationId);
    const action = String(body.action ?? "");
    const reason = String(body.reason ?? "").trim();
    if (
      !Number.isInteger(applicationId) ||
      !["approve", "reject", "needs_changes", "suspend"].includes(action)
    ) {
      return Response.json(
        { error: "Choose a valid application and review decision." },
        { status: 400 },
      );
    }
    if (["reject", "needs_changes", "suspend"].includes(action) && reason.length < 5) {
      return Response.json({ error: "Add a clear reason for this decision." }, { status: 400 });
    }
    const sql = getSql();
    const applications = await sql`
      SELECT app.*, users.clerk_id, users.id AS owner_user_id
      FROM driver_applications app JOIN users ON users.id = app.user_id
      WHERE app.id = ${applicationId} LIMIT 1;
    `;
    const app = applications[0];
    if (!app) return Response.json({ error: "Driver application not found." }, { status: 404 });
    if (isDriverApplicationSelfReview(clerkId, app.clerk_id)) {
      return Response.json(
        { error: "You cannot review your own driver application. Ask another Ridey admin." },
        { status: 403 },
      );
    }
    if (!canReviewDriverApplication(app.status, action)) {
      return Response.json(
        {
          error:
            action === "suspend"
              ? "Only an approved driver can be suspended."
              : "Only a submitted application can be approved, rejected, or returned for changes.",
        },
        { status: 409 },
      );
    }
    if (action === "approve") {
      const docs = await sql`
        SELECT doc.document_type, doc.status, doc.expires_on, doc.upload_confirmed, app.license_expiry
        FROM driver_documents doc JOIN driver_applications app ON app.id = doc.application_id
        WHERE doc.application_id = ${applicationId} AND doc.deleted_at IS NULL
          AND doc.document_type IN ('identity', 'license', 'registration', 'insurance', 'inspection')
        ORDER BY doc.uploaded_at DESC, doc.id DESC
      `;
      const documentIssue = getRequiredDriverDocumentIssue(docs);
      if (documentIssue)
        return Response.json(
          { error: `Review and approve the current ${documentIssue} document first.` },
          { status: 409 },
        );
    }

    const nextStatus =
      action === "approve" ? "approved" : action === "suspend" ? "suspended" : action;
    const reviewAction =
      action === "approve" ? "approved" : action === "suspend" ? "suspended" : action;
    const updated = await sql`
      WITH changed AS (
        UPDATE driver_applications SET status = ${nextStatus}, review_reason = ${reason || null},
          reviewer_clerk_id = ${clerkId}, reviewed_at = NOW(), updated_at = NOW()
        WHERE id = ${applicationId} AND status = ${app.status}
          AND (
            (${action} IN ('approve', 'reject', 'needs_changes') AND status IN ('submitted', 'in_review'))
            OR (${action} = 'suspend' AND status = 'approved')
          )
        RETURNING id
      ), recorded AS (
        INSERT INTO driver_application_reviews(application_id, actor_clerk_id, action, reason)
        SELECT id, ${clerkId}, ${reviewAction}, ${reason || null} FROM changed
        RETURNING application_id
      ), driver_created AS (
        INSERT INTO drivers(user_id, first_name, last_name, car_seats, rating, vehicle_make, vehicle_model,
          vehicle_year, vehicle_color, license_plate, is_online, is_suspended)
        SELECT ${app.owner_user_id}, ${app.legal_first_name}, ${app.legal_last_name}, ${app.vehicle_seats},
          NULL, ${app.vehicle_make}, ${app.vehicle_model}, ${app.vehicle_year}, ${app.vehicle_color},
          ${app.license_plate}, FALSE, FALSE
        FROM changed WHERE ${action === "approve"}
        ON CONFLICT (user_id) WHERE user_id IS NOT NULL DO UPDATE SET
          first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name, car_seats = EXCLUDED.car_seats,
          vehicle_make = EXCLUDED.vehicle_make, vehicle_model = EXCLUDED.vehicle_model,
          vehicle_year = EXCLUDED.vehicle_year, vehicle_color = EXCLUDED.vehicle_color,
          license_plate = EXCLUDED.license_plate, is_online = FALSE, is_suspended = FALSE
        RETURNING id
      ), driver_disabled AS (
        UPDATE drivers SET is_online = FALSE,
          is_suspended = CASE WHEN ${action === "suspend" || action === "reject"} THEN TRUE ELSE is_suspended END
        WHERE user_id = ${app.owner_user_id} AND EXISTS (SELECT 1 FROM changed)
          AND ${action !== "approve"}
        RETURNING id
      )
      SELECT changed.id FROM changed JOIN recorded ON recorded.application_id = changed.id;
    `;
    if (!updated[0]) {
      return Response.json(
        {
          error: "This application changed while you were reviewing it. Refresh the review queue.",
        },
        { status: 409 },
      );
    }
    return Response.json({ data: { applicationId, status: nextStatus } });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown database error";
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : "unknown";
    console.error("Admin driver decision failed:", code, detail);
    const safeDetail = detail
      .replace(/postgres(?:ql)?:\/\/\S+/gi, "[database connection]")
      .slice(0, 240);
    return Response.json(
      {
        error:
          process.env.NODE_ENV === "development"
            ? `Unable to save this review decision (${code}): ${safeDetail}`
            : "Unable to save this review decision.",
      },
      { status: 500 },
    );
  }
}
