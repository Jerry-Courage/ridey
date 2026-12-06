import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";
import { understandVoice, validVoiceInput } from "@/lib/server/voice-command";

/**
 * Turns a driver's voice clip into one of the actions their screen allows.
 * Only works out what was said; the app still does the action through the
 * normal routes, so every check there still applies.
 */
export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const body = await request.json();
    const input = validVoiceInput(body.audio, body.mimeType, body.allowed);
    if (!input)
      return Response.json(
        { error: "Couldn't hear that. Hold the button and speak." },
        { status: 400 },
      );
    const sql = getSql();
    const [driver] = await sql`
      SELECT d.id FROM drivers d JOIN users u ON u.id = d.user_id
      WHERE u.clerk_id = ${clerkId} LIMIT 1;
    `;
    if (!driver)
      return Response.json({ error: "Voice commands are for drivers." }, { status: 403 });

    const requests = Array.isArray(body.context?.requests)
      ? body.context.requests.slice(0, 5).map((item: Record<string, unknown>, i: number) => ({
          number: i + 1,
          pickup: String(item?.pickup ?? "").slice(0, 80),
          dropoff: String(item?.dropoff ?? "").slice(0, 80),
          fare: String(item?.fare ?? "").slice(0, 20),
        }))
      : [];
    const result = await understandVoice({
      ...input,
      context: {
        screen: body.context?.screen === "trip" ? "trip" : "dashboard",
        status: typeof body.context?.status === "string" ? body.context.status.slice(0, 30) : null,
        requests,
      },
      requestCount: requests.length,
    });
    if (!result)
      return Response.json(
        { error: "Voice isn't available right now. Use the buttons instead." },
        { status: 503 },
      );
    return Response.json({ data: result });
  } catch (error) {
    console.error("Voice command failed:", describeError(error));
    return Response.json({ error: "Couldn't understand that right now." }, { status: 500 });
  }
}
