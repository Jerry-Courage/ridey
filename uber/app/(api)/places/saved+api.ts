import { MAX_SAVED_PLACES, cleanLabel } from "@/lib/rider-memory";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { inServiceArea } from "@/lib/service-area";

const outdated = (error: unknown) =>
  !!error && typeof error === "object" && "code" in error && error.code === "42P01";

const outdatedResponse = () =>
  Response.json(
    {
      error:
        "Saved places need a database update. Run npm run db:migrate:ride-flow in the uber folder.",
      code: "DATABASE_OUTDATED",
    },
    { status: 503 },
  );

/** The rider's saved places, e.g. Home and Work. */
export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const rows = await getSql()`
      SELECT id, label, address, latitude::float8 AS latitude, longitude::float8 AS longitude
      FROM rider_places WHERE clerk_id = ${clerkId} ORDER BY updated_at DESC LIMIT ${MAX_SAVED_PLACES};
    `;
    return Response.json({ data: rows });
  } catch (error) {
    // Before the update, Copilot just has no saved places.
    if (outdated(error)) return Response.json({ data: [] });
    console.error("Saved places lookup failed:", describeError(error));
    return Response.json({ error: "Couldn't load your saved places." }, { status: 500 });
  }
}

/** Saves a place under a label; saving "Home" again moves Home. */
export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const body = await request.json();
    const label = cleanLabel(body.label);
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const address = typeof body.address === "string" ? body.address.trim().slice(0, 255) : "";
    if (!label) return Response.json({ error: "Give the place a short name." }, { status: 400 });
    if (!address || !Number.isFinite(latitude) || !Number.isFinite(longitude))
      return Response.json({ error: "Pick a place to save." }, { status: 400 });
    if (!inServiceArea({ latitude, longitude }))
      return Response.json({ error: "Ridey only operates in Ghana." }, { status: 422 });
    const sql = getSql();
    const count = await sql`
      SELECT COUNT(*)::int AS count FROM rider_places
      WHERE clerk_id = ${clerkId} AND LOWER(label) <> LOWER(${label});
    `;
    if (Number(count[0]?.count) >= MAX_SAVED_PLACES)
      return Response.json(
        { error: `You can save up to ${MAX_SAVED_PLACES} places. Remove one first.` },
        { status: 409 },
      );
    const rows = await sql`
      INSERT INTO rider_places (clerk_id, label, address, latitude, longitude)
      VALUES (${clerkId}, ${label}, ${address}, ${latitude}, ${longitude})
      ON CONFLICT (clerk_id, LOWER(label)) DO UPDATE SET
        label = EXCLUDED.label, address = EXCLUDED.address, latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude, updated_at = NOW()
      RETURNING id, label, address, latitude::float8 AS latitude, longitude::float8 AS longitude;
    `;
    return Response.json({ data: rows[0] }, { status: 201 });
  } catch (error) {
    if (outdated(error)) return outdatedResponse();
    console.error("Saving a place failed:", describeError(error));
    return Response.json({ error: "Couldn't save that place. Try again." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id)) return Response.json({ error: "Pick a place." }, { status: 400 });
  try {
    await getSql()`DELETE FROM rider_places WHERE id = ${id} AND clerk_id = ${clerkId}`;
    return Response.json({ data: { id } });
  } catch (error) {
    if (outdated(error)) return outdatedResponse();
    console.error("Removing a place failed:", describeError(error));
    return Response.json({ error: "Couldn't remove that place." }, { status: 500 });
  }
}
