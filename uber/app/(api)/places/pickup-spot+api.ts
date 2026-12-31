import { metersBetween } from "@/lib/motion";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { nearbyLandmarks } from "@/lib/server/google-places";
import { inServiceArea } from "@/lib/service-area";

/**
 * Pickup spot helper: the nearest easy-to-find landmark to the rider's pickup,
 * so they can wait there and tell the driver. Empty when there's none close by.
 */
export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const body = await request.json();
    const point = { latitude: Number(body.latitude), longitude: Number(body.longitude) };
    if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude))
      return Response.json({ error: "Set your pickup first." }, { status: 400 });
    if (!inServiceArea(point)) return Response.json({ data: null });
    const landmarks = await nearbyLandmarks(point);
    const nearest = landmarks
      .map((landmark) => ({ ...landmark, meters: Math.round(metersBetween(point, landmark)) }))
      .filter((landmark) => landmark.meters <= 150)
      .sort((a, b) => a.meters - b.meters)[0];
    return Response.json({ data: nearest ?? null });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    // A helper, not a must: no key or a failed lookup just means no suggestion.
    if (message !== "PLACES_NOT_CONFIGURED") console.error("Pickup spot lookup failed:", message);
    return Response.json({ data: null });
  }
}
