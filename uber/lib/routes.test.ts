import { formatLeg, navigationLinks, parseRoute } from "@/lib/routes";

describe("parseRoute", () => {
  it("returns one line and one set of stats per leg", () => {
    const route = parseRoute({
      features: [
        {
          geometry: {
            type: "MultiLineString",
            coordinates: [
              [
                [-1.57, 6.67],
                [-1.56, 6.68],
              ],
              [
                [-1.56, 6.68],
                [-1.55, 6.69],
              ],
            ],
          },
          properties: {
            legs: [
              { time: 240, distance: 1200 },
              { time: 600, distance: 3000 },
            ],
          },
        },
      ],
    });
    expect(route.legs).toHaveLength(2);
    expect(route.legs[0][1]).toEqual({ latitude: 6.68, longitude: -1.56 });
    expect(route.stats).toEqual([
      { seconds: 240, meters: 1200 },
      { seconds: 600, meters: 3000 },
    ]);
  });

  it("copes with a missing route", () => {
    expect(parseRoute({})).toEqual({ legs: [], stats: [] });
  });
});

describe("formatLeg", () => {
  it("shows minutes and a readable distance", () => {
    expect(formatLeg({ seconds: 240, meters: 1234 })).toBe("4 min · 1.2 km");
    expect(formatLeg({ seconds: 20, meters: 3 })).toBe("1 min · 10 m");
  });
});

describe("navigationLinks", () => {
  const target = { latitude: 6.6745, longitude: -1.5716 };

  it("opens Google Maps turn-by-turn on Android, with a web link as backup", () => {
    const links = navigationLinks("android", target);
    expect(links.google[0]).toBe("google.navigation:q=6.6745,-1.5716&mode=d");
    expect(links.google[1]).toContain("destination=6.6745,-1.5716");
  });

  it("offers Google Maps, Apple Maps and Waze on iPhone", () => {
    const links = navigationLinks("ios", target);
    expect(links.google[0]).toContain("comgooglemaps://");
    expect(links.apple).toContain("maps://?daddr=6.6745,-1.5716");
    expect(links.waze).toContain("waze://");
  });
});
