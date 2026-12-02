import { normalizeRideIntent, parseLocalRideIntent } from "@/lib/ride-intent";

import type { RidePreferences, RideTier } from "@/types/type";

const preferences: RidePreferences = {
  quiet: false,
  temperature: "neutral",
  luggageAssist: false,
  petFriendly: false,
  bags: 0,
};

describe("parseLocalRideIntent", () => {
  it("extracts a ride request without inventing a pickup", () => {
    const intent = parseLocalRideIntent(
      "Quiet ride to the airport with 2 bags by 4:15",
      preferences,
    );
    expect(intent.pickup).toBeNull();
    expect(intent.destination).toBe("the airport");
    expect(intent.quiet).toBe(true);
    expect(intent.bags).toBe(2);
    expect(intent.arriveBy).toBe("4:15");
  });

  it("keeps destination empty when the user did not provide one", () => {
    expect(parseLocalRideIntent("A quiet, warm ride please", preferences).destination).toBeNull();
  });

  it("clamps model values and falls back for invalid enum fields", () => {
    const fallback = parseLocalRideIntent("Ride to work", preferences);
    const normalized = normalizeRideIntent(
      { ...fallback, bags: 99, tier: "impossible" as RideTier },
      fallback,
    );
    expect(normalized.bags).toBe(20);
    expect(normalized.tier).toBe("comfort");
  });
});
