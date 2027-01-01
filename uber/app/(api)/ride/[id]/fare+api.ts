import { formatMoney } from "@/lib/copilot";
import { fareBreakdown, plainFareAnswer, type StoredPricing } from "@/lib/fare-breakdown";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { rideForParticipant } from "@/lib/server/ride-access";
import { breakdownForAi, explainCharge } from "@/lib/server/rider-ai";

/** "Why was I charged this?": the fare line by line, plus a short explanation. */
export async function GET(request: Request, { id }: { id: string }) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const rideId = Number(id);
  if (!Number.isInteger(rideId))
    return Response.json({ error: "Invalid ride id." }, { status: 400 });
  try {
    const ride = await rideForParticipant(getSql(), rideId, clerkId);
    if (!ride) return Response.json({ error: "Ride not found." }, { status: 404 });
    const charged = Number(ride.fare_price);
    const currency = String(ride.currency_code);
    const pricing = (ride.pricing ?? null) as StoredPricing;
    const { lines, facts } = fareBreakdown(pricing, charged, currency);
    const minutesBetween = (from: unknown, to: unknown) => {
      const start = from ? Date.parse(String(from)) : NaN;
      const end = to ? Date.parse(String(to)) : NaN;
      return Number.isFinite(start) && Number.isFinite(end) && end > start
        ? Math.round((end - start) / 60_000)
        : null;
    };
    const actualMinutes = minutesBetween(ride.started_at, ride.completed_at);
    const quotedMinutes = Number(ride.ride_time) || null;
    const format = (amount: number) => formatMoney(amount, currency);
    const answer =
      (await explainCharge({
        paid: format(charged),
        breakdown: breakdownForAi(lines, format),
        notes: facts,
        quotedMinutes,
        actualMinutes,
        stops: Array.isArray(ride.stops) ? ride.stops.length : 0,
        bookedAhead: !!ride.scheduled_for,
      })) ?? plainFareAnswer(lines, facts, charged, currency);
    return Response.json({ data: { answer, lines, total: charged, currency } });
  } catch (error) {
    console.error("Fare explanation failed:", describeError(error));
    return Response.json({ error: "Couldn't explain this fare right now." }, { status: 500 });
  }
}
