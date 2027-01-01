import { cleanRating } from "@/lib/ratings";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { rideForParticipant } from "@/lib/server/ride-access";

const badId = () => Response.json({ error: "Invalid ride id." }, { status: 400 });

/** The rider's rating for this trip, if they've left one. */
export async function GET(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId)) return badId();
  try {
    const sql = getSql();
    const ride = await rideForParticipant(sql, rideId, clerkId);
    if (!ride) return Response.json({ error: "Ride not found." }, { status: 404 });
    const rows = await sql`
      SELECT details FROM ride_events
      WHERE ride_id = ${rideId} AND event_type = 'rating'
      LIMIT 1;
    `;
    const details = rows[0]?.details ?? null;
    // Drivers never see which rider gave which rating.
    return Response.json({ data: { rated: ride.role === "rider" ? details : null } });
  } catch (error) {
    console.error("Rating lookup failed:", describeError(error));
    return Response.json({ error: "Couldn't load your rating." }, { status: 500 });
  }
}

/** The rider rates their driver once, after a completed trip. */
export async function POST(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId)) return badId();
  try {
    const rating = cleanRating(await request.json().catch(() => null));
    if (!rating) return Response.json({ error: "Pick from 1 to 5 stars." }, { status: 400 });
    const sql = getSql();
    const ride = await rideForParticipant(sql, rideId, clerkId);
    if (!ride || ride.role !== "rider")
      return Response.json({ error: "Ride not found." }, { status: 404 });
    if (ride.status !== "completed")
      return Response.json(
        { error: "You can rate your driver once the trip ends." },
        { status: 409 },
      );
    const drivers = await sql`SELECT driver_id FROM rides WHERE ride_id = ${rideId} LIMIT 1`;
    const driverId = drivers[0]?.driver_id;
    if (!driverId) return Response.json({ error: "This trip had no driver." }, { status: 409 });

    const inserted = await sql`
      INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
      SELECT ${rideId}, ${clerkId}, 'rating', ${JSON.stringify(rating)}::jsonb
      WHERE NOT EXISTS (
        SELECT 1 FROM ride_events WHERE ride_id = ${rideId} AND event_type = 'rating'
      )
      RETURNING id;
    `;
    if (!inserted[0])
      return Response.json({ error: "You've already rated this trip." }, { status: 409 });

    // Keep the driver's shown average in step with every rating they've received.
    await sql`
      UPDATE drivers SET rating = summary.average
      FROM (
        SELECT ROUND(AVG((e.details->>'stars')::numeric), 2) AS average
        FROM ride_events e JOIN rides r ON r.ride_id = e.ride_id
        WHERE e.event_type = 'rating' AND r.driver_id = ${driverId}
      ) AS summary
      WHERE drivers.id = ${driverId} AND summary.average IS NOT NULL;
    `;
    return Response.json({ data: rating }, { status: 201 });
  } catch (error) {
    console.error("Rating failed:", describeError(error));
    return Response.json({ error: "Couldn't save your rating. Try again." }, { status: 500 });
  }
}
