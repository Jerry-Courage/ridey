import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const url = new URL(request.url);
    const latitude = Number(url.searchParams.get("latitude"));
    const longitude = Number(url.searchParams.get("longitude"));
    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return Response.json(
        { error: "A valid rider location is required to search nearby drivers." },
        { status: 400 },
      );
    }
    const sql = getSql();
    const response = await sql`
      SELECT d.id, d.first_name, d.last_name, d.profile_image_url, d.car_image_url,
        d.car_seats, d.rating, d.vehicle_make, d.vehicle_model, d.vehicle_year,
        dl.latitude, dl.longitude, dl.heading, dl.updated_at
      FROM drivers d
      JOIN driver_applications app ON app.user_id = d.user_id AND app.status = 'approved'
      JOIN driver_locations dl ON dl.driver_id = d.id
      WHERE d.is_online = TRUE AND d.is_suspended = FALSE
        AND NOT EXISTS (
          SELECT 1 FROM rides active_ride
          WHERE active_ride.driver_id = d.id
            AND active_ride.status IN ('accepted', 'driver_arriving', 'in_progress')
        )
        AND dl.updated_at > NOW() - INTERVAL '90 seconds'
        AND NOT EXISTS (
          SELECT 1
          FROM (VALUES ('identity'), ('license'), ('registration')) AS required(document_type)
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
        AND 6371 * 2 * ASIN(SQRT(
          POWER(SIN(RADIANS(dl.latitude - ${latitude}) / 2), 2) +
          COS(RADIANS(${latitude})) * COS(RADIANS(dl.latitude)) *
          POWER(SIN(RADIANS(dl.longitude - ${longitude}) / 2), 2)
        )) <= ${Math.min(50, Math.max(1, Number(process.env.RIDE_MATCH_RADIUS_KM ?? 20)))}
      ORDER BY d.rating DESC NULLS LAST;
    `;
    return Response.json({ data: response });
  } catch (error) {
    console.error(
      "Nearby approved driver lookup failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Unable to load nearby drivers." }, { status: 500 });
  }
}
