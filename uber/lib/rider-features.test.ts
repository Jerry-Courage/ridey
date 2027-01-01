import { priceTips, peakEndsAt } from "@/lib/price-tips";
import {
  asksForRepeat,
  cleanLabel,
  matchSavedPlace,
  mentionsCommonLabel,
  parseSaveRequest,
  suggestTrip,
  tripToRepeat,
  type PastRide,
  type SavedPlace,
} from "@/lib/rider-memory";
import { addSample, checkInReason, type PositionSample } from "@/lib/safety";
import {
  checkScheduledTime,
  occurrencesBetween,
  parseLocalTime,
  parseWhen,
  zonedTimeToUtc,
} from "@/lib/schedule";
import { cleanStops, nextTarget, routeWaypoints } from "@/lib/stops";

import type { Quote } from "@/lib/copilot";

const home: SavedPlace = {
  id: 1,
  label: "Home",
  address: "Ayeduase Gate, Kumasi",
  latitude: 6.67,
  longitude: -1.56,
};
const mum: SavedPlace = {
  id: 2,
  label: "Mum's house",
  address: "Adum, Kumasi",
  latitude: 6.69,
  longitude: -1.62,
};

describe("saved places", () => {
  it("finds the place a rider names", () => {
    expect(matchSavedPlace("Take me home", [home, mum])?.id).toBe(1);
    expect(matchSavedPlace("drop me at my mums house please", [home, mum])?.id).toBe(2);
    expect(matchSavedPlace("Mum's house", [home, mum])?.id).toBe(2);
    expect(matchSavedPlace("Take me to Accra Mall", [home, mum])).toBeNull();
    expect(matchSavedPlace("homework help", [home])).toBeNull();
  });

  it("spots common places that aren't saved yet", () => {
    expect(mentionsCommonLabel("take me home")).toBe("Home");
    expect(mentionsCommonLabel("going to the office")).toBeNull();
    expect(mentionsCommonLabel("going to office")).toBe("Work");
    expect(mentionsCommonLabel("Accra Mall")).toBeNull();
  });

  it("reads save requests", () => {
    expect(parseSaveRequest("Save this as home")).toEqual({ label: "Home", query: null });
    expect(parseSaveRequest("save Adum as mum's house")).toEqual({
      label: "Mum's house",
      query: "Adum",
    });
    expect(parseSaveRequest("My work is Airport City")).toEqual({
      label: "Work",
      query: "Airport City",
    });
    expect(parseSaveRequest("Take me home")).toBeNull();
  });

  it("cleans labels", () => {
    expect(cleanLabel("  gym  ")).toBe("Gym");
    expect(cleanLabel("x")).toBeNull();
    expect(cleanLabel("a".repeat(41))).toBeNull();
  });
});

const ride = (destination: string, at: string, status = "completed"): PastRide => ({
  origin_address: "Tech Junction, Kumasi",
  destination_address: destination,
  origin_latitude: 6.68,
  origin_longitude: -1.57,
  destination_latitude: destination === "Work, Kumasi" ? 6.7 : 6.71,
  destination_longitude: -1.6,
  status,
  requested_at: at,
  created_at: at,
});

describe("repeat trips", () => {
  it("reads repeat requests", () => {
    expect(asksForRepeat("Same as yesterday")).toBe("yesterday");
    expect(asksForRepeat("same trip as last time")).toBe("last");
    expect(asksForRepeat("again")).toBe("last");
    expect(asksForRepeat("Take me to Adum")).toBeNull();
  });

  it("picks yesterday's finished trip nearest this time of day", () => {
    const now = new Date(2026, 11, 8, 8, 0);
    const rides = [
      ride("Evening Spot, Kumasi", new Date(2026, 11, 7, 18, 0).toISOString()),
      ride("Work, Kumasi", new Date(2026, 11, 7, 7, 40).toISOString()),
      ride("Cancelled, Kumasi", new Date(2026, 11, 7, 8, 0).toISOString(), "cancelled"),
    ];
    expect(tripToRepeat(rides, "yesterday", now)?.destination.title).toBe("Work");
    expect(tripToRepeat(rides, "last", now)?.destination.title).toBe("Evening Spot");
    expect(tripToRepeat([], "yesterday", now)).toBeNull();
  });

  it("suggests a usual trip, or saved places by time of day", () => {
    const now = new Date(2026, 11, 8, 7, 30); // Tuesday
    const rides = [
      ride("Work, Kumasi", new Date(2026, 11, 7, 7, 20).toISOString()),
      ride("Work, Kumasi", new Date(2026, 11, 4, 7, 45).toISOString()),
    ];
    expect(suggestTrip(rides, [], now)?.label).toBe("Work");
    expect(suggestTrip([], [home], new Date(2026, 11, 8, 18, 0))?.label).toBe("Home");
    expect(suggestTrip([], [home], new Date(2026, 11, 8, 12, 0))).toBeNull();
  });
});

describe("booking ahead", () => {
  const now = new Date(2026, 11, 8, 15, 0); // 3 pm

  it("understands times", () => {
    expect(parseWhen("take me to Adum tomorrow at 7am", now)).toEqual(new Date(2026, 11, 9, 7, 0));
    expect(parseWhen("at 6:30pm", now)).toEqual(new Date(2026, 11, 8, 18, 30));
    expect(parseWhen("ride at 7", now)).toEqual(new Date(2026, 11, 8, 19, 0));
    expect(parseWhen("in 2 hours", now)).toEqual(new Date(2026, 11, 8, 17, 0));
    expect(parseWhen("in 5 minutes", now)).toBeNull();
    expect(parseWhen("I want to arrive by 7pm", now)).toBeNull();
    expect(parseWhen("I'm at 2 bags", now)).toBeNull();
    expect(parseWhen("Take me to Accra Mall", now)).toBeNull();
  });

  it("checks the booking window", () => {
    const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
    expect(checkScheduledTime(at(30), now.getTime()).at).toBeInstanceOf(Date);
    expect(checkScheduledTime(at(5), now.getTime()).error).toMatch(/20 minutes/);
    expect(checkScheduledTime(at(8 * 1440), now.getTime()).error).toMatch(/7 days/);
    expect(checkScheduledTime("soon", now.getTime()).error).toBeTruthy();
  });

  it("finds repeat trips in a time zone", () => {
    expect(parseLocalTime("07:30")).toEqual([7, 30]);
    expect(parseLocalTime("7:30")).toBeNull();
    expect(zonedTimeToUtc({ year: 2026, month: 12, day: 8 }, 7, 30, "Africa/Accra")).toEqual(
      new Date(Date.UTC(2026, 11, 8, 7, 30)),
    );
    expect(zonedTimeToUtc({ year: 2026, month: 12, day: 8 }, 7, 30, "Africa/Lagos")).toEqual(
      new Date(Date.UTC(2026, 11, 8, 6, 30)),
    );
    const weekdays = { local_time: "07:30", days: [1, 2, 3, 4, 5], time_zone: "Africa/Accra" };
    // Saturday 5 Dec 2026 to Wednesday 9 Dec 08:00 UTC: the weekend is skipped.
    const found = occurrencesBetween(
      weekdays,
      new Date(Date.UTC(2026, 11, 5, 6, 0)),
      new Date(Date.UTC(2026, 11, 9, 8, 0)),
    );
    expect(found.map((date) => date.toISOString())).toEqual([
      "2026-12-07T07:30:00.000Z",
      "2026-12-08T07:30:00.000Z",
      "2026-12-09T07:30:00.000Z",
    ]);
  });
});

describe("stops", () => {
  it("keeps valid stops, at most three", () => {
    const stop = { address: "Kejetia", latitude: 6.69, longitude: -1.62 };
    expect(cleanStops([stop, { address: "", latitude: 1, longitude: 1 }, "x"])).toEqual([stop]);
    expect(cleanStops([stop, stop, stop, stop])).toHaveLength(3);
    expect(cleanStops([{ address: "A", latitude: "6.1", longitude: "-1.2" }])).toEqual([
      { address: "A", latitude: 6.1, longitude: -1.2 },
    ]);
    expect(cleanStops(null)).toEqual([]);
  });

  it("heads to the next stop, then the drop-off", () => {
    const stops = [{ address: "Kejetia", latitude: 6.69, longitude: -1.62 }];
    const dropoff = { address: "Adum", latitude: 6.7, longitude: -1.63 };
    expect(nextTarget(stops, 0, dropoff)).toMatchObject({ address: "Kejetia", stopNumber: 1 });
    expect(nextTarget(stops, 1, dropoff)).toMatchObject({ address: "Adum", stopNumber: null });
    expect(
      routeWaypoints({ latitude: 1, longitude: 2 }, stops, { latitude: 3, longitude: 4 }),
    ).toBe("1,2|6.69,-1.62|3,4");
  });
});

describe("safety check-ins", () => {
  const dropoff = { latitude: 6.7, longitude: -1.6 };
  const at = (minutesAgo: number, lat = 6.65): PositionSample => ({
    latitude: lat,
    longitude: -1.6,
    at: 1_000_000_000 - minutesAgo * 60_000,
  });
  const now = 1_000_000_000;

  it("asks when the car has stood still for five minutes", () => {
    const samples = [at(6), at(4), at(2), at(0)];
    expect(
      checkInReason({ samples, destination: dropoff, startedAt: null, expectedMinutes: 20, now }),
    ).toBe("stopped");
  });

  it("does not ask while the car is moving or near the drop-off", () => {
    const moving = [at(6, 6.6), at(4, 6.62), at(2, 6.64), at(0, 6.66)];
    expect(
      checkInReason({
        samples: moving,
        destination: dropoff,
        startedAt: null,
        expectedMinutes: 20,
        now,
      }),
    ).toBeNull();
    const parked = [at(6, 6.699), at(3, 6.699), at(0, 6.699)];
    expect(
      checkInReason({
        samples: parked,
        destination: dropoff,
        startedAt: null,
        expectedMinutes: 20,
        now,
      }),
    ).toBeNull();
  });

  it("asks when the car heads away or the trip runs long", () => {
    const away = [at(4, 6.68), at(2, 6.66), at(0, 6.64)];
    expect(
      checkInReason({
        samples: away,
        destination: dropoff,
        startedAt: null,
        expectedMinutes: 20,
        now,
      }),
    ).toBe("off_route");
    const moving = [at(1, 6.6), at(0, 6.62)];
    expect(
      checkInReason({
        samples: moving,
        destination: dropoff,
        startedAt: now - 50 * 60_000,
        expectedMinutes: 20,
        now,
      }),
    ).toBe("long_trip");
  });

  it("keeps samples at least 10 seconds apart", () => {
    const first = addSample([], at(1));
    expect(addSample(first, { ...at(1), at: at(1).at + 5_000 })).toHaveLength(1);
    expect(addSample(first, at(0))).toHaveLength(2);
  });
});

describe("price tips", () => {
  const quote: Quote = {
    id: "q",
    fare: 40,
    currency: "GHS",
    distance: 8000,
    duration: 1200,
    fares: { car: 40, keke: 30, bike: 22 },
    surge: { car: 1.3, keke: 1, bike: 1 },
    rush: true,
  };

  it("points to cheaper rides and explains busy and peak pricing", () => {
    const tips = priceTips(quote, "car", { now: new Date(2026, 11, 8, 8, 0) });
    expect(tips.map((tip) => tip.kind)).toEqual(["cheaper", "busy", "peak"]);
    expect(tips[0].text).toMatch(/bike is .*18.* cheaper/);
    expect(tips[2].text).toMatch(/9:30 am/);
  });

  it("respects bags and pets", () => {
    expect(priceTips(quote, "car", { bags: 2, now: new Date(2026, 11, 8, 12, 0) })[0]?.kind).toBe(
      "busy",
    );
    expect(priceTips(quote, "car", { bags: 1, now: new Date(2026, 11, 8, 12, 0) })[0].text).toMatch(
      /keke/,
    );
  });

  it("knows when peaks end", () => {
    expect(peakEndsAt(new Date(2026, 11, 8, 17, 0))).toBe("7:30 pm");
    expect(peakEndsAt(new Date(2026, 11, 8, 12, 0))).toBeNull();
  });
});

describe("withoutWhen", () => {
  it("drops the booking time but keeps arrival times", () => {
    const { withoutWhen } = jest.requireActual("@/lib/schedule");
    expect(withoutWhen("Take me to Adum tomorrow at 7am")).toBe("Take me to Adum");
    expect(withoutWhen("to Circle in 2 hours, quiet please")).toBe("to Circle, quiet please");
    expect(withoutWhen("to the airport tonight, arrive by 9pm")).toBe(
      "to the airport, arrive by 9pm",
    );
    expect(withoutWhen("Book me a ride to Adum for later")).toBe("Book me a ride to Adum");
  });
});

describe("ride later options", () => {
  it("offers a week of days and future 15-minute slots", () => {
    const { dayOptions, timeOptions } = jest.requireActual("@/lib/schedule");
    const now = new Date(2026, 11, 8, 23, 0);
    const days = dayOptions(now);
    expect(days).toHaveLength(7);
    expect(days[1].label).toBe("Tomorrow");
    expect(timeOptions(days[0].date, now)).toHaveLength(2); // 23:30 and 23:45
    expect(timeOptions(days[1].date, now)).toHaveLength(96);
  });
});
