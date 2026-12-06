import {
  asksAboutPrice,
  cheapestVehicle,
  confirmRideParams,
  detectVehicle,
  explainFare,
  mergeIntent,
  type Quote,
} from "./copilot";
import { parseLocalRideIntent } from "./ride-intent";

import type { RidePreferences } from "@/types/type";

const prefs: RidePreferences = {
  quiet: false,
  temperature: "neutral",
  luggageAssist: false,
  petFriendly: false,
  bags: 0,
};

const quote: Quote = {
  id: "q1",
  fare: 40,
  currency: "GHS",
  distance: 6200,
  duration: 840,
  fares: { car: 40, keke: 30, bike: 22 },
  surge: { car: 1.3, keke: 1, bike: 1 },
  rush: false,
  bookingFee: 1,
};

describe("Ghana-aware ride requests", () => {
  it("knows okada and pragya", () => {
    expect(parseLocalRideIntent("okada to Adum", prefs).vehicle).toBe("bike");
    expect(parseLocalRideIntent("pragya to Kejetia", prefs).vehicle).toBe("keke");
  });

  it("searches for the landmark, not the direction", () => {
    expect(parseLocalRideIntent("drop me opposite Melcom", prefs).destination).toBe("Melcom");
  });

  it("keeps the rider's description out of the destination and in the pickup note", () => {
    const intent = parseLocalRideIntent(
      "Take me to Adum, I'm by the blue gate wearing a red shirt",
      prefs,
    );
    expect(intent.destination).toBe("Adum");
    expect(intent.pickupNote).toBe("I'm by the blue gate wearing a red shirt");
  });

  it("spots a request for the cheapest ride", () => {
    expect(parseLocalRideIntent("cheapest way to Tech Junction", prefs).cheapest).toBe(true);
    expect(parseLocalRideIntent("take me to Circle", prefs).cheapest).toBe(false);
  });

  it("uses the vehicle the AI picked up when the words don't name one", () => {
    const intent = { ...parseLocalRideIntent("to Madina", prefs), vehicle: "keke" as const };
    expect(detectVehicle("to Madina", intent)).toBe("keke");
  });

  it("drops 'cheapest' once the rider chooses a vehicle", () => {
    const first = parseLocalRideIntent("cheapest ride to Adum", prefs);
    const next = parseLocalRideIntent("switch to a car", prefs);
    expect(mergeIntent(first, next).cheapest).toBe(false);
    expect(mergeIntent(first, parseLocalRideIntent("make it quiet", prefs)).cheapest).toBe(true);
  });
});

describe("cheapestVehicle", () => {
  it("picks the lowest price", () => {
    expect(cheapestVehicle(quote, null)).toBe("bike");
  });

  it("never puts bags or pets on a bike", () => {
    const oneBag = { ...parseLocalRideIntent("to Adum with 1 bag", prefs) };
    expect(cheapestVehicle(quote, oneBag)).toBe("keke");
    const pet = { ...parseLocalRideIntent("to the vet with my dog", prefs) };
    expect(cheapestVehicle(quote, pet)).toBe("car");
  });
});

describe("explainFare", () => {
  it("explains a busy-time car price from the real quote and points to a cheaper ride", () => {
    const text = explainFare(quote, "car");
    expect(text).toContain("6.2 km");
    expect(text).toContain("1.3× normal");
    expect(text).toContain("booking fee");
    expect(text).toContain("A bike is cheaper right now");
  });

  it("says when the price is the normal one", () => {
    const text = explainFare(quote, "bike");
    expect(text).toContain("this is the normal price");
    expect(text).not.toContain("cheaper");
  });

  it("recognises price questions", () => {
    expect(asksAboutPrice("why is it so expensive?")).toBe(true);
    expect(asksAboutPrice("How come the fare is high")).toBe(true);
    expect(asksAboutPrice("take me to Accra Mall")).toBe(false);
  });
});

describe("pickup note hand-off", () => {
  it("passes the note to the confirm screen only when there is one", () => {
    expect(confirmRideParams(quote, "car", "Blue gate").pickupNote).toBe("Blue gate");
    expect("pickupNote" in confirmRideParams(quote, "car", null)).toBe(false);
  });
});
