import { formatMoney, shortPlace } from "@/lib/copilot";
import { metersBetween } from "@/lib/motion";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { rideForParticipant } from "@/lib/server/ride-access";
import { answerTripQuestion } from "@/lib/server/trip-help";
import { cleanStops, nextTarget } from "@/lib/stops";

/** Answers a rider's or driver's question about their trip from its live data. */
export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const body = await request.json();
    const rideId = Number(body.rideId);
    const question = typeof body.question === "string" ? body.question.trim().slice(0, 300) : "";
    if (!Number.isInteger(rideId) || question.length < 2)
      return Response.json({ error: "Ask a question about your trip." }, { status: 400 });
    const ride = await rideForParticipant(getSql(), rideId, clerkId);
    if (!ride) return Response.json({ error: "Ride not found." }, { status: 404 });
    const driverAt =
      ride.driver_latitude != null
        ? { latitude: Number(ride.driver_latitude), longitude: Number(ride.driver_longitude) }
        : null;
    // During the trip the car heads to the next stop, then the drop-off.
    const target = nextTarget(cleanStops(ride.stops), Number(ride.current_stop), {
      address: String(ride.destination_address),
      latitude: Number(ride.destination_latitude),
      longitude: Number(ride.destination_longitude),
    });
    const heading =
      ride.status === "in_progress"
        ? target.point
        : { latitude: Number(ride.origin_latitude), longitude: Number(ride.origin_longitude) };
    const eta = Number(body.etaMinutes);
    const answer = await answerTripQuestion(question, {
      role: ride.role,
      status: String(ride.status),
      pickup: shortPlace(String(ride.origin_address)),
      dropoff: shortPlace(String(ride.destination_address)),
      nextStop: target.stopNumber ? shortPlace(target.address) : null,
      driverName: ride.driver_first_name ?? null,
      vehicle:
        [ride.vehicle_color, ride.vehicle_make, ride.vehicle_model].filter(Boolean).join(" ") ||
        null,
      plate: ride.license_plate ?? null,
      etaMinutes: Number.isFinite(eta) && eta >= 0 && eta < 600 ? Math.round(eta) : null,
      distanceKm: driverAt ? Math.round(metersBetween(driverAt, heading) / 100) / 10 : null,
      fare: formatMoney(Number(ride.fare_price), String(ride.currency_code)),
    });
    if (!answer)
      return Response.json(
        { error: "The trip helper isn't available right now. Call your driver from this screen." },
        { status: 503 },
      );
    return Response.json({ data: { answer } });
  } catch (error) {
    console.error("Trip question failed:", describeError(error));
    return Response.json({ error: "Couldn't answer that right now." }, { status: 500 });
  }
}
