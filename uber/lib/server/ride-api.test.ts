import { PATCH as updateAvailability } from "@/app/(api)/driver/availability+api";
import { POST as acceptRide } from "@/app/(api)/ride/[id]/accept+api";
import { POST as settleRide } from "@/app/(api)/ride/[id]/settlement+api";
import { PATCH as updateRideStatus } from "@/app/(api)/ride/[id]/status+api";
import { POST as createRide } from "@/app/(api)/ride/create+api";
import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId } from "@/lib/server/auth";
import { getSql } from "@/lib/server/db";

jest.mock("@/lib/server/auth", () => ({
  authenticatedClerkUserId: jest.fn(),
  unauthorizedResponse: jest.fn(() =>
    Response.json({ error: "Sign in to continue." }, { status: 401 }),
  ),
}));

jest.mock("@/lib/server/db", () => ({ getSql: jest.fn() }));
jest.mock("@/lib/server/accounts", () => ({ getRideyUser: jest.fn() }));

const mockSql = jest.fn();

function sqlForLastCall() {
  const [strings] = mockSql.mock.calls.at(-1) ?? [];
  return (strings as TemplateStringsArray | undefined)?.join(" ") ?? "";
}

describe("ride lifecycle API handlers", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("rider_clerk");
    (getRideyUser as jest.Mock).mockResolvedValue({ id: 7 });
    (getSql as jest.Mock).mockReturnValue(mockSql);
    mockSql.mockResolvedValue([]);
  });

  it("requires a quote and atomically claims it before creating a ride", async () => {
    const missingQuote = await createRide(
      new Request("http://localhost/ride/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(missingQuote.status).toBe(400);
    expect(mockSql).not.toHaveBeenCalled();

    const response = await createRide(
      new Request("http://localhost/ride/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quoteId: "quote-1" }),
      }),
    );
    // Stale searches are expired first so they can't block the new booking.
    expect(String(mockSql.mock.calls[0][0])).toContain("status = 'expired'");
    const values = mockSql.mock.calls[1].slice(1);
    expect(response.status).toBe(409);
    expect(sqlForLastCall()).toContain("UPDATE ride_quotes SET used_at = NOW()");
    expect(sqlForLastCall()).toContain("used_at IS NULL");
    // The ride is booked at the price quoted for the chosen vehicle class.
    expect(sqlForLastCall()).toContain("vehicle_fares->>");
    expect(values).toContain("quote-1");
    expect(values).toContain("rider_clerk");
    expect(values).toContain("car");
  });

  it("accepts only the next driver status and scopes it to the assigned driver", async () => {
    const invalid = await updateRideStatus(
      new Request("http://localhost/ride/12/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "teleported" }),
      }),
      { id: "12" },
    );
    expect(invalid.status).toBe(400);
    expect(mockSql).not.toHaveBeenCalled();

    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("driver_clerk");
    const response = await updateRideStatus(
      new Request("http://localhost/ride/12/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "driver_arriving" }),
      }),
      { id: "12" },
    );
    const values = mockSql.mock.calls[0].slice(1);
    expect(response.status).toBe(409);
    expect(sqlForLastCall()).toContain("u.clerk_id =");
    expect(sqlForLastCall()).toContain("r.status = ANY");
    expect(values).toContain("driver_clerk");
    expect(values.flat()).toContain("accepted");
  });

  it("only lets an approved driver with current location and approved documents claim a ride", async () => {
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("driver_clerk");
    mockSql.mockResolvedValue([
      { ride_id: 12, status: "accepted", driver_id: 4, accepted_at: "2026-11-26T12:00:00Z" },
    ]);

    const response = await acceptRide(
      new Request("http://localhost/ride/12/accept", { method: "POST" }),
      { id: "12" },
    );
    const query = sqlForLastCall();
    const values = mockSql.mock.calls[0].slice(1);

    expect(response.status).toBe(200);
    expect(query).toContain("app.status = 'approved'");
    expect(query).toContain("d.is_online = TRUE AND d.is_suspended = FALSE");
    expect(query).toContain("loc.updated_at > NOW() - INTERVAL '90 seconds'");
    expect(query).toContain("driver_documents doc");
    expect(query).toContain("newer.uploaded_at, newer.id");
    expect(query).toContain("UPDATE rides r SET driver_id = d.id, status = 'accepted'");
    expect(query).toContain("r.status = 'searching' AND r.driver_id IS NULL");
    expect(values).toContain(12);
    expect(values).toContain(7);
    expect(values).toContain("driver_clerk");
  });

  it("blocks an unapproved driver from going online without writing a location", async () => {
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("driver_clerk");
    mockSql
      .mockResolvedValueOnce([{ id: 4, is_suspended: false, application_status: "submitted" }])
      .mockResolvedValueOnce([]);

    const response = await updateAvailability(
      new Request("http://localhost/driver/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ online: true, latitude: 5.6, longitude: -0.2 }),
      }),
    );

    expect(response.status).toBe(403);
    expect(mockSql).toHaveBeenCalledTimes(2);
    expect(sqlForLastCall()).toContain("UPDATE drivers SET is_online = FALSE");
    expect(
      mockSql.mock.calls.some(([strings]) =>
        String(strings).includes("INSERT INTO driver_locations"),
      ),
    ).toBe(false);
  });

  it("requires a valid GPS fix before an approved driver can go online", async () => {
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("driver_clerk");

    const response = await updateAvailability(
      new Request("http://localhost/driver/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ online: true, latitude: 95, longitude: -0.2 }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mockSql).not.toHaveBeenCalled();
  });

  it("allows rider cancellation only through the rider-owned ride query", async () => {
    mockSql.mockResolvedValue([{ ride_id: 12, status: "cancelled" }]);
    const response = await updateRideStatus(
      new Request("http://localhost/ride/12/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled", reason: "Changed plans" }),
      }),
      { id: "12" },
    );
    const values = mockSql.mock.calls[0].slice(1);
    expect(response.status).toBe(200);
    expect(sqlForLastCall()).toContain("user_id =");
    expect(sqlForLastCall()).toContain("'accepted', 'driver_arriving'");
    expect(values).toContain("rider_clerk");
    expect(values).toContain("Changed plans");
  });

  it("returns the driver to the queue when a trip completes", async () => {
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("driver_clerk");
    mockSql.mockResolvedValue([{ ride_id: 12, status: "completed" }]);
    const response = await updateRideStatus(
      new Request("http://localhost/ride/12/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "completed" }),
      }),
      { id: "12" },
    );
    expect(response.status).toBe(200);
    expect(sqlForLastCall()).toContain("UPDATE drivers SET is_online = TRUE");
    expect(mockSql.mock.calls[0].slice(1).flat()).toContain("in_progress");
  });

  it("lets only the assigned driver hand a ride back to the queue before the trip starts", async () => {
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("driver_clerk");
    const response = await updateRideStatus(
      new Request("http://localhost/ride/12/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "released" }),
      }),
      { id: "12" },
    );
    const query = sqlForLastCall();
    expect(response.status).toBe(409);
    expect(query).toContain("status = 'searching', driver_id = NULL");
    expect(query).toContain("r.status IN ('accepted', 'driver_arriving')");
    expect(query).toContain("u.clerk_id =");
    expect(query).toContain("INSERT INTO ride_driver_declines");
    expect(mockSql.mock.calls[0].slice(1)).toContain("driver_clerk");
  });

  it("lets the driver confirm payment directly when they name the method", async () => {
    (authenticatedClerkUserId as jest.Mock).mockResolvedValue("driver_clerk");
    mockSql.mockResolvedValue([
      { ride_id: 12, settlement_method: "cash", settlement_status: "driver_confirmed" },
    ]);
    const response = await settleRide(
      new Request("http://localhost/ride/12/settlement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm_paid", method: "cash" }),
      }),
      { id: "12" },
    );
    expect(response.status).toBe(200);
    expect(sqlForLastCall()).toContain("r.settlement_status IN ('pending', 'disputed')");
    expect(mockSql.mock.calls[0].slice(1)).toContain("cash");
  });

  it("records supported post-trip methods only for the completed rider's trip", async () => {
    const invalid = await settleRide(
      new Request("http://localhost/ride/12/settlement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "report_paid", method: "card" }),
      }),
      { id: "12" },
    );
    expect(invalid.status).toBe(400);
    expect(mockSql).not.toHaveBeenCalled();

    mockSql.mockResolvedValue([
      { ride_id: 12, settlement_method: "mobile_money", settlement_status: "rider_reported" },
    ]);
    const response = await settleRide(
      new Request("http://localhost/ride/12/settlement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "report_paid", method: "mobile_money" }),
      }),
      { id: "12" },
    );
    const values = mockSql.mock.calls[0].slice(1);
    expect(response.status).toBe(200);
    expect(sqlForLastCall()).toContain("user_id =");
    expect(sqlForLastCall()).toContain("AND status = 'completed'");
    expect(values).toContain("rider_clerk");
    expect(values).toContain("mobile_money");
  });
});
