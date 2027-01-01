import {
  calculateFareAmount,
  isRushHour,
  parseFareRateInput,
  priceTrip,
  pricingRuleFromRow,
  roundToStep,
  surgeMultiplier,
} from "@/lib/server/fare-rates";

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

describe("pricing rules", () => {
  const rule = pricingRuleFromRow({
    currency_code: "GHS ",
    base_fare: "1.60",
    per_kilometer: "0.66",
    per_minute: "0.19",
    minimum_fare: "4.00",
    booking_fee: "1.00",
    bike_multiplier: "0.6",
    keke_multiplier: "0.8",
    rush_hour_multiplier: "1.2",
    surge_max: "1.5",
    rounding_step: "0.5",
    time_zone: "Africa/Accra",
  });
  const trip = { distanceMeters: 8_637, durationSeconds: 1_452, rule };
  const saturdayNoon = new Date("2026-12-05T12:00:00Z");
  const wednesdayMorning = new Date("2026-12-02T07:30:00Z");

  it("fills in defaults for settings a rate row does not have yet", () => {
    const old = pricingRuleFromRow({
      currency_code: "GHS",
      base_fare: "1.6",
      per_kilometer: "0.66",
      per_minute: "0.19",
      minimum_fare: "4",
      time_zone: "Not/AZone",
    });
    expect(old.bookingFee).toBe(0);
    expect(old.bikeMultiplier).toBe(0.6);
    expect(old.roundingStep).toBe(0.5);
    expect(old.timeZone).toBe("Africa/Accra");
  });

  it("prices every vehicle class off-peak, with the booking fee and rounding", () => {
    const price = priceTrip({ ...trip, at: saturdayNoon });
    expect(price.fares).toEqual({ car: 13, keke: 10.5, bike: 8 });
    expect(price.rush).toBe(false);
    expect(price.bookingFee).toBe(1);
  });

  it("applies the rush-hour multiplier on weekday peaks", () => {
    const price = priceTrip({ ...trip, at: wednesdayMorning });
    expect(price.rush).toBe(true);
    expect(price.fares.car).toBe(15.5);
  });

  it("applies busy pricing only to the vehicle class that is short of drivers", () => {
    const price = priceTrip({
      ...trip,
      at: saturdayNoon,
      market: { car: { demand: 4, supply: 1 }, bike: { demand: 1, supply: 0 } },
    });
    expect(price.surge).toEqual({ car: 1.5, keke: 1, bike: 1 });
    expect(price.fares.car).toBe(19);
    expect(price.fares.bike).toBe(8);
  });

  it("detects rush hour in the rate's own time zone", () => {
    expect(isRushHour(new Date("2026-12-02T09:00:00Z"), "Africa/Accra")).toBe(true);
    expect(isRushHour(new Date("2026-12-02T09:00:00Z"), "Africa/Lagos")).toBe(false);
    expect(isRushHour(new Date("2026-12-02T17:00:00Z"), "Africa/Accra")).toBe(true);
    expect(isRushHour(new Date("2026-12-05T08:00:00Z"), "Africa/Accra")).toBe(false);
  });

  it("raises busy pricing gradually and caps it", () => {
    expect(surgeMultiplier(1, 0, 1.5)).toBe(1);
    expect(surgeMultiplier(3, 3, 1.5)).toBe(1);
    expect(surgeMultiplier(3, 1, 2)).toBe(1.4);
    expect(surgeMultiplier(10, 0, 1.5)).toBe(1.5);
    expect(surgeMultiplier(10, 0, 1)).toBe(1);
  });

  it("rounds to the configured step", () => {
    expect(roundToStep(23.37, 0.5)).toBe(23.5);
    expect(roundToStep(23.37, 0)).toBe(23.37);
    expect(roundToStep(1_234.4, 1, 0)).toBe(1_234);
  });

  it("parses optional pricing settings and rejects bad ones", () => {
    const base = {
      countryCode: "GH",
      currencyCode: "GHS",
      baseFare: 10,
      perKilometer: 2,
      perMinute: 1,
      minimumFare: 5,
    };
    expect(
      parseFareRateInput({ ...base, bookingFee: "1", surgeMax: "1.5", timeZone: "Africa/Accra" })
        .data,
    ).toMatchObject({ bookingFee: 1, surgeMax: 1.5, timeZone: "Africa/Accra" });
    expect(parseFareRateInput({ ...base, bikeMultiplier: 0 })).toEqual({
      error: "Bike share must be between 0.1 and 3.",
    });
    expect(parseFareRateInput({ ...base, timeZone: "Mars/Base" })).toEqual({
      error: "Enter a valid time zone, e.g. Africa/Accra.",
    });
  });
});
