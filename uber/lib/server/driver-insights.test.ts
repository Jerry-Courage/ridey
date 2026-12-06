import {
  fallbackCoach,
  hotspotCells,
  hotspotTip,
  localParts,
  summarizeTrips,
  type TripRow,
} from "@/lib/server/driver-insights";

const now = new Date("2026-12-06T12:00:00Z"); // Sunday
const trip = (daysAgo: number, hourUtc: number, fare: number, area = "Adum"): TripRow => {
  const at = new Date(now.getTime() - daysAgo * 86_400_000);
  at.setUTCHours(hourUtc, 0, 0, 0);
  return { fare, currency: "GHS", meters: 5000, at, area };
};

describe("summarizeTrips", () => {
  const trips = [
    trip(2, 17, 40), // Friday 17:00 Accra
    trip(2, 18, 35),
    trip(9, 17, 30, "Kejetia"),
    trip(9, 16, 25),
    trip(4, 8, 20, "Kejetia"),
  ];
  const insights = summarizeTrips(trips, now);

  it("splits this week from last week", () => {
    expect(insights.thisWeek.trips).toBe(3);
    expect(insights.thisWeek.earnings).toBe(95);
    expect(insights.lastWeek.trips).toBe(2);
    expect(insights.thisWeek.perKm).toBeCloseTo(95 / 15);
  });

  it("finds the best-paying time and the usual pickup area", () => {
    expect(insights.bestWindows[0]).toMatchObject({ day: "Friday", hours: "15:00–18:00" });
    expect(insights.topAreas[0]).toEqual({ area: "Adum", trips: 3 });
  });

  it("writes a plain summary without AI", () => {
    const coach = fallbackCoach(insights);
    expect(coach.headline).toContain("GH₵ 95.00 from 3 trips");
    expect(coach.headline).toContain("up 73%");
    expect(coach.tips[0]).toContain("Friday");
  });

  it("uses Accra time", () => {
    expect(localParts(new Date("2026-12-04T23:30:00Z"), "Africa/Accra")).toEqual({
      weekday: 5,
      hour: 23,
    });
  });
});

describe("hotspots", () => {
  it("groups nearby requests and ranks the last hour higher", () => {
    const cells = hotspotCells([
      { latitude: 6.6931, longitude: -1.6244, area: "Adum", recent: true },
      { latitude: 6.6935, longitude: -1.6241, area: "Adum", recent: true },
      { latitude: 6.675, longitude: -1.571, area: "KNUST", recent: false },
      { latitude: 6.6752, longitude: -1.5712, area: "KNUST", recent: false },
      { latitude: 6.6, longitude: -1.5, area: "Lonely", recent: false },
    ]);
    expect(cells.map((cell) => cell.label)).toEqual(["Adum", "KNUST"]);
    expect(hotspotTip(cells)).toBe("Busiest near you: Adum (2 requests in the last hour).");
  });

  it("says when it's quiet", () => {
    expect(hotspotTip([])).toMatch(/quiet/);
  });
});
