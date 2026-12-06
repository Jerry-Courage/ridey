import { bearingBetween, lerpAngle, lerpPoint, metersBetween, nextHeading } from "@/lib/motion";

const knust = { latitude: 6.6745, longitude: -1.5716 };

describe("motion helpers", () => {
  it("measures distance and direction", () => {
    const north = { latitude: 6.6845, longitude: -1.5716 };
    const east = { latitude: 6.6745, longitude: -1.5616 };
    expect(Math.round(metersBetween(knust, north))).toBe(1112);
    expect(Math.round(bearingBetween(knust, north))).toBe(0);
    expect(Math.round(bearingBetween(knust, east))).toBe(90);
  });

  it("turns the short way round", () => {
    expect(lerpAngle(350, 10, 0.5)).toBeCloseTo(0);
    expect(lerpAngle(10, 350, 0.5)).toBeCloseTo(0);
    expect(lerpAngle(0, 90, 0.5)).toBeCloseTo(45);
  });

  it("moves part of the way between two points", () => {
    const half = lerpPoint(knust, { latitude: 6.6845, longitude: -1.5616 }, 0.5);
    expect(half.latitude).toBeCloseTo(6.6795, 6);
    expect(half.longitude).toBeCloseTo(-1.5666, 6);
  });

  it("faces the direction of travel, and doesn't spin when parked", () => {
    const ahead = { latitude: 6.6755, longitude: -1.5716 };
    expect(Math.round(nextHeading(knust, ahead, 200, 90))).toBe(0);
    const jitter = { latitude: 6.67451, longitude: -1.5716 };
    expect(nextHeading(knust, jitter, 200, 90)).toBe(90);
    expect(nextHeading(knust, jitter, 200, null)).toBe(200);
  });
});
