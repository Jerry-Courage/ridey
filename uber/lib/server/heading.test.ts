import { normalizeDriverHeading } from "@/lib/server/heading";

describe("driver heading normalization", () => {
  it("rounds fractional compass readings for the smallint column", () => {
    expect(normalizeDriverHeading(347.6)).toBe(348);
    expect(normalizeDriverHeading(12.2)).toBe(12);
  });

  it("normalizes 360 degrees to north", () => {
    expect(normalizeDriverHeading(360)).toBe(0);
    expect(normalizeDriverHeading(359.8)).toBe(0);
  });

  it("drops absent and invalid readings", () => {
    expect(normalizeDriverHeading(null)).toBeNull();
    expect(normalizeDriverHeading(-1)).toBeNull();
    expect(normalizeDriverHeading(361)).toBeNull();
    expect(normalizeDriverHeading(Number.NaN)).toBeNull();
  });
});
