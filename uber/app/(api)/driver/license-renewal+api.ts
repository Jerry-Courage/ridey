import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const body = await request.json();
    const licenseNumber = String(body.licenseNumber ?? "").trim();
    const licenseExpiry = String(body.licenseExpiry ?? "").trim();
    const expiry = new Date(`${licenseExpiry}T00:00:00.000Z`);
    if (
      !licenseNumber ||
      licenseNumber.length > 80 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(licenseExpiry) ||
      Number.isNaN(expiry.valueOf()) ||
      expiry.toISOString().slice(0, 10) !== licenseExpiry ||
      licenseExpiry < new Date().toISOString().slice(0, 10)
    ) {
      return Response.json(
        {
          error:
            "Enter a valid licence number and current expiry date before uploading the renewed licence.",
        },
        { status: 400 },
      );
    }
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const rows =
      await sql`SELECT id FROM driver_applications WHERE user_id = ${user.id} AND status = 'approved' LIMIT 1`;
    const application = rows[0];
    if (!application)
      return Response.json(
        { error: "Only an approved driver can renew an existing licence." },
        { status: 409 },
      );
    await sql.transaction((tx) => [
      tx`UPDATE driver_applications SET license_number = ${licenseNumber}, license_expiry = ${licenseExpiry}, updated_at = NOW() WHERE id = ${application.id}`,
      tx`UPDATE driver_documents SET status = 'pending', reviewer_clerk_id = NULL, review_reason = NULL, reviewed_at = NULL
        WHERE application_id = ${application.id} AND document_type = 'license' AND deleted_at IS NULL`,
      tx`UPDATE drivers SET is_online = FALSE WHERE user_id = ${user.id}`,
    ]);
    return Response.json({ data: { updated: true, online: false } });
  } catch (error) {
    console.error(
      "Driver licence renewal update failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Unable to update your licence details." }, { status: 500 });
  }
}
