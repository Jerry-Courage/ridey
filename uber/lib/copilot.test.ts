import {
  confirmRideParams,
  fareFor,
  quoteFromParams,
  detectVehicle,
  formatDistance,
  formatDuration,
  formatMoney,
  looksLikePlace,
  wantsLater,
  mergeIntent,
  preferenceChips,
  recentPlaces,
} from "./copilot";
import { parseLocalRideIntent } from "./ride-intent";

import type { Ride, RidePreferences } from "@/types/type";

const prefs: RidePreferences = {
  quiet: false,
  temperature: "neutral",
  luggageAssist: false,
  petFriendly: false,
  bags: 0,
};

describe("mergeIntent", () => {
  it("keeps the destination when a follow-up only changes preferences", () => {
    const first = parseLocalRideIntent("Take me to Accra Mall, arrive by 6pm", prefs);
    const followUp = parseLocalRideIntent("make it quiet please", prefs);
    const merged = mergeIntent(first, followUp);
    expect(merged.destination).toBe("Accra Mall");
    expect(merged.arriveBy).toBe("6pm");
    expect(merged.quiet).toBe(true);
  });

  it("switches destination when the follow-up names a new one", () => {
    const first = parseLocalRideIntent("Take me to Accra Mall", prefs);
    const merged = mergeIntent(first, parseLocalRideIntent("actually go to the airport", prefs));
    expect(merged.destination).toBe("the airport");
  });
});

describe("detectVehicle", () => {
  const intent = parseLocalRideIntent("to the market", prefs);
  it("honours the vehicle the rider names", () => {
    expect(detectVehicle("quick okada to the market", intent)).toBe("bike");
    expect(detectVehicle("a keke to the market", intent)).toBe("keke");
  });
  it("prefers a car for luggage and pets, otherwise keeps the previous choice", () => {
    expect(detectVehicle("", { ...intent, bags: 2 }, "bike")).toBe("car");
    expect(detectVehicle("make it quiet", intent, "keke")).toBe("keke");
  });
});

describe("looksLikePlace", () => {
  it("accepts bare place names and rejects preference replies", () => {
    expect(looksLikePlace("Accra Mall")).toBe(true);
    expect(looksLikePlace("Kotoka International Airport")).toBe(true);
    expect(looksLikePlace("make it quiet")).toBe(false);
    expect(looksLikePlace("I have 2 bags")).toBe(false);
    expect(looksLikePlace("hi")).toBe(false);
    expect(looksLikePlace("can you book me something?")).toBe(false);
    expect(looksLikePlace("Can you book me a ride for later")).toBe(false);
    expect(looksLikePlace("I need a ride")).toBe(false);
    expect(looksLikePlace("book a trip")).toBe(false);
    expect(looksLikePlace("Ridge Hospital")).toBe(true);
  });
});

describe("wantsLater", () => {
  it("spots booking ahead without a time", () => {
    expect(wantsLater("Can you book me a ride for later")).toBe(true);
    expect(wantsLater("schedule a ride to Adum")).toBe(true);
    expect(wantsLater("take me to Adum")).toBe(false);
  });
});

describe("presentation helpers", () => {
  it("summarises preferences as chips", () => {
    const intent = parseLocalRideIntent(
      "to the airport with 2 bags, quiet, arrive by 6:30pm",
      prefs,
    );
    expect(preferenceChips(intent)).toEqual(["Arrive by 6:30pm", "2 bags", "Quiet ride"]);
  });

  it("formats durations and distances", () => {
    expect(formatDuration(540)).toBe("9 min");
    expect(formatDuration(4500)).toBe("1 h 15 min");
    expect(formatDistance(850)).toBe("850 m");
    expect(formatDistance(5400)).toBe("5.4 km");
    expect(formatDistance(23000)).toBe("23 km");
  });

  it("builds confirm-ride params", () => {
    expect(
      confirmRideParams(
        { id: "7", fare: 35, currency: "GHS", distance: 5400, duration: 540 },
        "bike",
      ),
    ).toEqual({
      quoteId: "7",
      fare: "35",
      currency: "GHS",
      distance: "5400",
      duration: "540",
      pricing: "{}",
      vehicle: "bike",
    });
  });

  it("carries per-vehicle prices to the confirm screen and back", () => {
    const quote = {
      id: "8",
      fare: 23.5,
      currency: "GHS",
      distance: 8000,
      duration: 1500,
      fares: { car: 23.5, keke: 19, bike: 14.5 },
      surge: { car: 1.2, keke: 1, bike: 1 },
      rush: true,
      bookingFee: 1,
    };
    const restored = quoteFromParams(confirmRideParams(quote, "keke"));
    expect(restored).toEqual(quote);
    expect(fareFor(restored!, "keke")).toBe(19);
    // Quotes made before per-vehicle pricing fall back to the single fare.
    expect(fareFor({ id: "1", fare: 30, currency: "GHS", distance: 1, duration: 1 }, "bike")).toBe(
      30,
    );
    expect(quoteFromParams({ quoteId: "2", fare: "12", pricing: "not json" })?.fare).toBe(12);
    expect(quoteFromParams({})).toBeNull();
  });

  it("lists distinct recent destinations, newest first", () => {
    const ride = (address: string, lat = 5.6): Ride =>
      ({
        destination_address: address,
        destination_latitude: lat,
        destination_longitude: -0.18,
      }) as Ride;
    const places = recentPlaces(
      [
        ride("Accra Mall, Spintex Rd"),
        ride("accra mall, spintex rd"),
        ride("Osu, Accra"),
        ride("Bad", NaN),
      ],
      3,
    );
    expect(places.map((place) => place.title)).toEqual(["Accra Mall", "Osu"]);
    expect(places[0].subtitle).toBe("Spintex Rd");
  });
});

describe("formatMoney", () => {
  it("writes cedis as GH₵ on every phone", () => {
    expect(formatMoney(16, "GHS")).toBe("GH₵16.00");
    expect(formatMoney(1234.5, "GHS")).toBe("GH₵1,234.50");
    expect(formatMoney(-6, "GHS")).toBe("-GH₵6.00");
    expect(formatMoney(Number.NaN, "GHS")).toBe("—");
  });
});
