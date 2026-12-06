import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { autocomplete, validSessionToken } from "@/lib/server/google-places";

export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  if (query.length < 2) return Response.json({ data: [] });
  const latitude = Number(url.searchParams.get("lat"));
  const longitude = Number(url.searchParams.get("lng"));
  const near =
    url.searchParams.has("lat") && Number.isFinite(latitude) && Number.isFinite(longitude)
      ? { latitude, longitude }
      : null;
  const session = url.searchParams.get("session");
  try {
    const data = await autocomplete(query, near, validSessionToken(session) ? session : undefined);
    return Response.json({ data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "PLACES_NOT_CONFIGURED")
      return Response.json(
        { error: "Place search isn't set up on the server.", code: "PLACES_NOT_CONFIGURED" },
        { status: 503 },
      );
    console.error("Place search failed:", message || "unknown");
    return Response.json({ error: "Place search is unavailable right now." }, { status: 502 });
  }
}
