import { fetchAPI } from "@/lib/fetch";
import { normalizeRideIntent, parseLocalRideIntent } from "@/lib/ride-intent";

import type { RideIntent, RidePreferences } from "@/types/type";

type IntentResponse = {
  data?: Partial<RideIntent>;
  source?: "model" | "smart rules";
};

export async function planRide(
  text: string,
  preferences: RidePreferences,
  authToken?: string | null,
): Promise<{
  intent: RideIntent;
  source: "model" | "smart rules";
}> {
  const fallback = parseLocalRideIntent(text, preferences);
  try {
    const response = (await fetchAPI("/(api)/ai/intent", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({ text: text.trim().slice(0, 1000), preferences }),
    })) as IntentResponse;
    return {
      intent: normalizeRideIntent(response.data ?? {}, fallback),
      source: response.source === "model" ? "model" : "smart rules",
    };
  } catch {
    return { intent: fallback, source: "smart rules" };
  }
}
