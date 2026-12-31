import { POST as createRideQuote } from "@/app/(api)/ride/quote+api";
import { authenticatedClerkUserId } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";
import { getCountryCodeAt, getGeoapifyQuote } from "@/lib/server/geo";

jest.mock("@/lib/server/auth", () => ({
  authenticatedClerkUserId: jest.fn(),
  unauthorizedResponse: jest.fn(() => Response.json({ error: "Unauthorized." }, { status: 401 })),
}));

jest.mock("@/lib/server/db", () => ({ getSql: jest.fn() }));
jest.mock("@/lib/server/geo", () => ({
  getCountryCodeAt: jest.fn(),
  getGeoapifyQuote: jest.fn(),
}));

const mockSql = jest.fn();
const rideRequest = {
  origin: { latitude: 5.6037, longitude: -0.187 },
  destination: { latitude: 5.6502, longitude: -0.196 },
  originAddress: "  Osu, Accra  ",
  destinationAddress: "Kotoka International Airport",
};

function lastQuery() {
  const [strings] = mockSql.mock.calls.at(-1) ?? [];
  return (strings as TemplateStringsArray | undefined)?.join(" ") ?? "";
}

describe("ride fare quote API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("rider_clerk");
    (getSql as jest.Mock).mockReturnValue(mockSql);
    (getCountryCodeAt as jest.Mock).mockResolvedValue("GH");
    (getGeoapifyQuote as jest.Mock).mockResolvedValue({
      distanceMeters: 8_637,
      durationSeconds: 1_452,
    });
    mockSql.mockResolvedValue([]);
  });

  it("uses the pickup country's active currency and fare rate for the saved quote", async () => {
    mockSql
      .mockResolvedValueOnce([
        {
          currency_code: "GHS",
          base_fare: "1.60",
          per_kilometer: "0.66",
          per_minute: "0.19",
          minimum_fare: "4.00",
          booking_fee: "1.00",
          rush_hour_multiplier: "1.0",
          surge_max: "1.5",
          rounding_step: "0.5",
        },
      ])
      .mockResolvedValueOnce([
        { vehicle_type: "car", demand: 0, supply: 3 },
        { vehicle_type: "keke", demand: 0, supply: 1 },
        { vehicle_type: "bike", demand: 0, supply: 0 },
      ])
      .mockResolvedValueOnce([
        {
          id: "quote-1",
          currency_code: "GHS",
          fare_amount: "13.00",
          distance_m: 8_637,
          duration_seconds: 1_452,
        },
      ]);

    const response = await createRideQuote(
      new Request("http://localhost/ride/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rideRequest),
      }),
    );
    const payload = await response.json();
    const insertValues = mockSql.mock.calls[2].slice(1);

    expect(response.status).toBe(200);
    expect(payload.data.currency_code).toBe("GHS");
    expect(payload.data.fare_amount).toBe("13.00");
    expect(payload.data.fares).toEqual({ car: 13, keke: 10.5, bike: 8 });
    expect(payload.data.booking_fee).toBe(1);
    expect(payload.data.surge).toEqual({ car: 1, keke: 1, bike: 1 });
    expect(String(mockSql.mock.calls[0][0]).includes("country_code =")).toBe(true);
    expect(mockSql.mock.calls[0].slice(1)).toContain("GH");
    expect(String(mockSql.mock.calls[1][0])).toContain("status = 'searching'");
    expect(lastQuery()).toContain("INSERT INTO ride_quotes");
    expect(insertValues).toContain("rider_clerk");
    expect(insertValues).toContain("Osu, Accra");
    expect(insertValues).toContain(13);
    expect(insertValues).toContain(JSON.stringify({ car: 13, keke: 10.5, bike: 8 }));
    expect(getCountryCodeAt).toHaveBeenCalledWith(5.6037, -0.187);
    expect(getGeoapifyQuote).toHaveBeenCalledWith(rideRequest.origin, rideRequest.destination, []);
  });

  it("raises the price of a vehicle class that is short of drivers", async () => {
    mockSql
      .mockResolvedValueOnce([
        {
          currency_code: "GHS",
          base_fare: "1.60",
          per_kilometer: "0.66",
          per_minute: "0.19",
          minimum_fare: "4.00",
          booking_fee: "1.00",
          surge_max: "1.5",
          rounding_step: "0.5",
        },
      ])
      .mockResolvedValueOnce([{ vehicle_type: "car", demand: 4, supply: 1 }])
      .mockResolvedValueOnce([{ id: "quote-2", currency_code: "GHS", fare_amount: "19.00" }]);

    const response = await createRideQuote(
      new Request("http://localhost/ride/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rideRequest),
      }),
    );
    const payload = await response.json();

    expect(payload.data.surge.car).toBe(1.5);
    expect(payload.data.fares.car).toBe(19);
    expect(payload.data.fares.bike).toBe(8);
  });

  it("skips the demand lookup when busy pricing is turned off", async () => {
    mockSql
      .mockResolvedValueOnce([
        {
          currency_code: "GHS",
          base_fare: "1.60",
          per_kilometer: "0.66",
          per_minute: "0.19",
          minimum_fare: "4.00",
          surge_max: "1",
        },
      ])
      .mockResolvedValueOnce([{ id: "quote-3", currency_code: "GHS", fare_amount: "12.00" }]);

    const response = await createRideQuote(
      new Request("http://localhost/ride/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rideRequest),
      }),
    );

    expect(response.status).toBe(200);
    expect(mockSql).toHaveBeenCalledTimes(2);
    expect(lastQuery()).toContain("INSERT INTO ride_quotes");
  });

  it("does not save a quote when the pickup country has no active fare rate", async () => {
    mockSql.mockResolvedValueOnce([]);

    const response = await createRideQuote(
      new Request("http://localhost/ride/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rideRequest),
      }),
    );
    const payload = await response.json();

    expect(response.status).toBe(409);
    expect(payload.code).toBe("FARE_RATE_NOT_CONFIGURED");
    expect(payload.countryCode).toBe("GH");
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it("says the database needs updating when the new fare columns are missing", async () => {
    mockSql.mockRejectedValueOnce(Object.assign(new Error("column missing"), { code: "42703" }));

    const response = await createRideQuote(
      new Request("http://localhost/ride/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rideRequest),
      }),
    );
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.code).toBe("DATABASE_OUTDATED");
  });

  it("rejects invalid coordinates before asking for a route or fare", async () => {
    const response = await createRideQuote(
      new Request("http://localhost/ride/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...rideRequest, origin: { latitude: 91, longitude: 0 } }),
      }),
    );

    expect(response.status).toBe(400);
    expect(getGeoapifyQuote).not.toHaveBeenCalled();
    expect(getCountryCodeAt).not.toHaveBeenCalled();
    expect(mockSql).not.toHaveBeenCalled();
  });
});
