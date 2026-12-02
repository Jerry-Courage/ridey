import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

export async function POST(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const claimed = await sql`
      WITH selected_driver AS (
        SELECT d.id, app.vehicle_type FROM drivers d
        JOIN driver_applications app ON app.user_id = d.user_id AND app.status = 'approved'
        JOIN driver_locations loc ON loc.driver_id = d.id AND loc.updated_at > NOW() - INTERVAL '90 seconds'
        WHERE d.user_id = ${user.id} AND d.is_online = TRUE AND d.is_suspended = FALSE
          AND NOT EXISTS (
            SELECT 1 FROM rides active_ride
            WHERE active_ride.driver_id = d.id
              AND active_ride.status IN ('accepted', 'driver_arriving', 'in_progress')
          )
          AND NOT EXISTS (
            SELECT 1 FROM (VALUES ('identity'), ('license'), ('registration')) AS required(document_type)
            WHERE NOT EXISTS (
              SELECT 1 FROM driver_documents doc
              WHERE doc.application_id = app.id AND doc.document_type = required.document_type
                AND doc.deleted_at IS NULL AND doc.upload_confirmed = TRUE AND doc.status = 'approved'
                AND (
                  required.document_type = 'identity'
                  OR (
                    CASE WHEN required.document_type = 'license' THEN app.license_expiry ELSE doc.expires_on END IS NOT NULL
                    AND CASE WHEN required.document_type = 'license' THEN app.license_expiry ELSE doc.expires_on END >= CURRENT_DATE
                  )
                )
                AND NOT EXISTS (
                  SELECT 1 FROM driver_documents newer
                  WHERE newer.application_id = doc.application_id AND newer.document_type = doc.document_type
                    AND newer.deleted_at IS NULL
                    AND (newer.uploaded_at, newer.id) > (doc.uploaded_at, doc.id)
                )
            )
          )
        FOR UPDATE OF d
      ), claimed_ride AS (
        UPDATE rides r SET driver_id = d.id, status = 'accepted', accepted_at = NOW()
        FROM selected_driver d
        WHERE r.ride_id = ${rideId} AND r.status = 'searching' AND r.driver_id IS NULL
          AND r.requested_at > NOW() - INTERVAL '5 minutes'
          AND r.user_id <> ${clerkId}
          AND COALESCE(r.ride_preferences->>'vehicleType', 'car') = d.vehicle_type
        RETURNING r.ride_id, r.status, r.driver_id, r.accepted_at
      ), driver_offline AS (
        UPDATE drivers SET is_online = FALSE WHERE id = (SELECT driver_id FROM claimed_ride)
        RETURNING id
      ), audited AS (
        INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
        SELECT ride_id, ${clerkId}, 'ride_accepted' FROM claimed_ride
        RETURNING ride_id
      )
      SELECT claimed_ride.* FROM claimed_ride
      JOIN driver_offline ON driver_offline.id = claimed_ride.driver_id
      JOIN audited USING (ride_id);
    `;
    if (!claimed[0])
      return Response.json(
        { error: "This request has already been accepted or your driver account is unavailable." },
        { status: 409 },
      );
    return Response.json({ data: claimed[0] });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return Response.json(
        { error: "You already have an active trip. Finish it before accepting another." },
        { status: 409 },
      );
    }
    console.error("Ride acceptance failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "Unable to accept this ride request." }, { status: 500 });
  }
}
