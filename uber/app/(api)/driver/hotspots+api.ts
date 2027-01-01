import { shortPlace } from "@/lib/copilot";
import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { hotspotCells, hotspotTip } from "@/lib/server/driver-insights";
import { inServiceArea } from "@/lib/service-area";

/** About 15 km around the driver, in degrees. */
const RADIUS_DEG = 0.14;

/**
 * Where riders have been asking for rides: the last hour, plus the same time
 * of week over the last four weeks. Only pickup points are used, never riders.
 */
export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const url = new URL(request.url);
  const latitude = Number(url.searchParams.get("lat"));
  const longitude = Number(url.searchParams.get("lng"));
  if (!inServiceArea({ latitude, longitude }))
    return Response.json({ error: "Send a location in Ghana." }, { status: 400 });
  try {
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const drivers = await sql`
      SELECT d.id FROM drivers d
      JOIN driver_applications app ON app.user_id = d.user_id
      WHERE d.user_id = ${user.id} AND app.status = 'approved'
      LIMIT 1;
    `;
    if (!drivers[0]) return Response.json({ error: "Driver profile not found." }, { status: 404 });
    const rows = await sql`
      SELECT origin_latitude, origin_longitude, origin_address,
        requested_at > NOW() - INTERVAL '60 minutes' AS recent
      FROM rides
      WHERE requested_at IS NOT NULL
        AND origin_latitude BETWEEN ${latitude - RADIUS_DEG} AND ${latitude + RADIUS_DEG}
        AND origin_longitude BETWEEN ${longitude - RADIUS_DEG} AND ${longitude + RADIUS_DEG}
        AND (
          requested_at > NOW() - INTERVAL '60 minutes'
          OR (
            requested_at > NOW() - INTERVAL '28 days'
            AND EXTRACT(ISODOW FROM requested_at AT TIME ZONE 'Africa/Accra')
              = EXTRACT(ISODOW FROM NOW() AT TIME ZONE 'Africa/Accra')
            AND ABS(
              EXTRACT(HOUR FROM requested_at AT TIME ZONE 'Africa/Accra')
              - EXTRACT(HOUR FROM NOW() AT TIME ZONE 'Africa/Accra')
            ) <= 1
          )
        )
      LIMIT 2000;
    `;
    const hotspots = hotspotCells(
      rows.map((row) => ({
        latitude: Number(row.origin_latitude),
        longitude: Number(row.origin_longitude),
        area: shortPlace(String(row.origin_address ?? "")),
        recent: row.recent === true,
      })),
    );
    return Response.json({ data: { hotspots, tip: hotspotTip(hotspots) } });
  } catch (error) {
    console.error("Driver hotspots failed:", describeError(error));
    return Response.json({ error: "Couldn't load busy areas." }, { status: 500 });
  }
}
