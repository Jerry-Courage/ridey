import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { placeDetails, validPlaceId, validSessionToken } from "@/lib/server/google-places";
import { inServiceArea } from "@/lib/service-area";

export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const url = new URL(request.url);
  const placeId = url.searchParams.get("id");
  if (!validPlaceId(placeId))
    return Response.json({ error: "Choose a place from the list." }, { status: 400 });
  const session = url.searchParams.get("session");
  try {
    const place = await placeDetails(placeId, validSessionToken(session) ? session : undefined);
    if (!place)
      return Response.json({ error: "We couldn't find that place on the map." }, { status: 404 });
    if (!inServiceArea(place))
      return Response.json({ error: "Ridey only operates in Ghana." }, { status: 422 });
    return Response.json({ data: place });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "PLACES_NOT_CONFIGURED")
      return Response.json(
        { error: "Place search isn't set up on the server.", code: "PLACES_NOT_CONFIGURED" },
        { status: 503 },
      );
    console.error("Place details failed:", message || "unknown");
    return Response.json({ error: "We couldn't open that place right now." }, { status: 502 });
  }
}
