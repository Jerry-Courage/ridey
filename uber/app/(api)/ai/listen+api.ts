import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError } from "@/lib/server/db";
import { listenToRider, validAudio } from "@/lib/server/rider-ai";

const recent = new Map<string, number[]>();
const PER_MINUTE = 12;

/**
 * Copilot voice: turns a rider's voice clip (English, Pidgin or Twi) into a
 * clear English request. Copilot then handles it like typed text, so nothing
 * is booked without the rider confirming.
 */
export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  const now = Date.now();
  const times = (recent.get(clerkId) ?? []).filter((time) => time > now - 60_000);
  if (times.length >= PER_MINUTE)
    return Response.json(
      { error: "That's a lot of voice messages. Try again in a minute." },
      { status: 429 },
    );
  recent.set(clerkId, [...times, now]);
  try {
    const body = await request.json();
    const input = validAudio(body.audio, body.mimeType);
    if (!input)
      return Response.json(
        { error: "Couldn't hear that. Hold the mic and speak." },
        { status: 400 },
      );
    const result = await listenToRider(input);
    if (!result)
      return Response.json(
        { error: "Voice isn't available right now. Type instead." },
        { status: 503 },
      );
    return Response.json({ data: result });
  } catch (error) {
    console.error("Copilot voice failed:", describeError(error));
    return Response.json({ error: "Couldn't understand that right now." }, { status: 500 });
  }
}
