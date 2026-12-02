import { calculateFareAmount, parseFareRateInput } from "@/lib/server/fare-rates";

describe("fare calculation", () => {
  const ghRate = {
    currencyCode: "GHS",
    baseFare: 1.6,
    perKilometer: 0.66,
    perMinute: 0.19,
    minimumFare: 4,
  };

  it("applies distance and time rates and rounds to the currency precision", () => {
    expect(
      calculateFareAmount({ distanceMeters: 8_637, durationSeconds: 1_452, rate: ghRate }),
    ).toBe(11.9);
  });

  it("applies the minimum fare for short trips", () => {
    expect(calculateFareAmount({ distanceMeters: 500, durationSeconds: 300, rate: ghRate })).toBe(
      4,
    );
  });

  it("uses the currency's fraction-digit precision", () => {
    expect(
      calculateFareAmount({
        distanceMeters: 1_000,
        durationSeconds: 0,
        rate: {
          ...ghRate,
          currencyCode: "JPY",
          baseFare: 0,
          perKilometer: 1.6,
          perMinute: 0,
          minimumFare: 0.1,
        },
      }),
    ).toBe(2);
  });
});

describe("fare rate input", () => {
  it("normalizes country and currency codes and parses populated fare values", () => {
    expect(
      parseFareRateInput({
        countryCode: " gh ",
        currencyCode: " ghs ",
        baseFare: "12.5",
        perKilometer: "4",
        perMinute: "0.5",
        minimumFare: "12.5",
      }),
    ).toEqual({
      data: {
        countryCode: "GH",
        currencyCode: "GHS",
        baseFare: 12.5,
        perKilometer: 4,
        perMinute: 0.5,
        minimumFare: 12.5,
      },
    });
  });

  it("rejects blank inputs instead of silently converting them to zero", () => {
    expect(
      parseFareRateInput({
        countryCode: "GH",
        currencyCode: "GHS",
        baseFare: "",
        perKilometer: "",
        perMinute: "",
        minimumFare: "",
      }),
    ).toEqual({
      error: "Enter a two-letter country code, ISO currency code, and all four fare values.",
    });
  });

  it("requires a positive minimum fare", () => {
    expect(
      parseFareRateInput({
        countryCode: "GH",
        currencyCode: "GHS",
        baseFare: 0,
        perKilometer: 0,
        perMinute: 0,
        minimumFare: 0,
      }),
    ).toEqual({ error: "Minimum fare must be greater than zero." });
  });

  it("rejects unsupported currencies and non-finite or excessive values", () => {
    const base = {
      countryCode: "GH",
      currencyCode: "GHS",
      baseFare: 10,
      perKilometer: 2,
      perMinute: 1,
      minimumFare: 5,
    };
    expect(parseFareRateInput({ ...base, currencyCode: "ZZZ" })).toEqual({
      error: "That currency code is not supported.",
    });
    expect(parseFareRateInput({ ...base, baseFare: Number.POSITIVE_INFINITY })).toEqual({
      error: "Fare values must be finite, non-negative, and no greater than 1,000,000.",
    });
  });
});
