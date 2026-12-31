import { summarizeRatings } from "@/lib/ratings";
import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";

/** The signed-in driver's own profile: vehicle, trips and what riders said. */
export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json({ error: "Your Ridey profile is not ready yet." }, { status: 409 });
    const sql = getSql();
    const drivers = await sql`
      SELECT d.id, d.first_name, d.last_name, d.profile_image_url, d.vehicle_make,
        d.vehicle_model, d.vehicle_year, d.vehicle_color, d.license_plate,
        a.vehicle_type, a.reviewed_at
      FROM drivers d
      LEFT JOIN driver_applications a ON a.user_id = d.user_id
      WHERE d.user_id = ${user.id}
      LIMIT 1;
    `;
    const driver = drivers[0];
    if (!driver) return Response.json({ error: "Driver profile not found." }, { status: 404 });

    const [trips, ratings] = await Promise.all([
      sql`
        SELECT COUNT(*)::int AS count, MIN(COALESCE(completed_at, requested_at)) AS first_trip
        FROM rides WHERE driver_id = ${driver.id} AND status = 'completed';
      `,
      sql`
        SELECT e.details, e.created_at
        FROM ride_events e JOIN rides r ON r.ride_id = e.ride_id
        WHERE e.event_type = 'rating' AND r.driver_id = ${driver.id}
        ORDER BY e.created_at DESC
        LIMIT 500;
      `,
    ]);
    const parsed = ratings.map((row) => ({
      stars: Number(row.details?.stars),
      tags: Array.isArray(row.details?.tags) ? (row.details.tags as string[]) : [],
      comment: typeof row.details?.comment === "string" ? row.details.comment : "",
      at: row.created_at,
    }));

    return Response.json({
      data: {
        firstName: driver.first_name,
        lastName: driver.last_name,
        photo: driver.profile_image_url ?? null,
        vehicle: {
          type: driver.vehicle_type ?? "car",
          make: driver.vehicle_make,
          model: driver.vehicle_model,
          year: driver.vehicle_year,
          color: driver.vehicle_color,
          plate: driver.license_plate,
        },
        trips: Number(trips[0]?.count) || 0,
        drivingSince: driver.reviewed_at ?? trips[0]?.first_trip ?? null,
        ratings: summarizeRatings(parsed),
        // Riders stay anonymous: only the stars, compliments, words and date are shared.
        recent: parsed
          .filter((rating) => rating.comment || rating.tags.length)
          .slice(0, 8)
          .map(({ stars, tags, comment, at }) => ({ stars, tags, comment, at })),
      },
    });
  } catch (error) {
    console.error("Driver profile failed:", describeError(error));
    return Response.json({ error: "Couldn't load your profile." }, { status: 500 });
  }
}
