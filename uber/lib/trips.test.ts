import { groupTripsByDay, matchesTripFilter, tripStatus, tripSummary } from "./trips";

import type { Ride } from "@/types/type";

const ride = (overrides: Partial<Ride>): Ride =>
  ({
    origin_address: "Osu, Accra",
    destination_address: "Accra Mall, Spintex Rd",
    fare_price: 30,
    currency_code: "GHS",
    status: "completed",
    settlement_status: "driver_confirmed",
    user_id: "rider",
    created_at: "2026-12-02T09:00:00",
    ...overrides,
  }) as Ride;

describe("tripStatus", () => {
  it("maps ride and settlement states to labels", () => {
    expect(tripStatus(ride({}))).toEqual({ label: "Completed", tone: "success" });
    expect(tripStatus(ride({ settlement_status: "pending" })).label).toBe("Settle payment");
    expect(tripStatus(ride({ settlement_status: "disputed" })).tone).toBe("danger");
    expect(tripStatus(ride({ status: "cancelled" })).label).toBe("Cancelled");
    expect(tripStatus(ride({ status: "driver_arriving" })).label).toBe("Driver coming");
  });
});

describe("filters and summary", () => {
  const rides = [
    ride({}),
    ride({ settlement_status: "pending", fare_price: 20 }),
    ride({ status: "cancelled" }),
    ride({ fare_price: 100, currency_code: "NGN" }),
    ride({ user_id: "someone-else", fare_price: 999 }),
  ];

  it("filters by trip state", () => {
    expect(rides.filter((item) => matchesTripFilter(item, "to_settle"))).toHaveLength(1);
    expect(rides.filter((item) => matchesTripFilter(item, "cancelled"))).toHaveLength(1);
    expect(rides.filter((item) => matchesTripFilter(item, "completed"))).toHaveLength(3);
  });

  it("totals only the rider's own trips in the most common currency", () => {
    expect(tripSummary(rides, "rider")).toEqual({
      trips: 3,
      toSettle: 1,
      spent: { amount: 50, currency: "GHS" },
    });
  });
});

describe("groupTripsByDay", () => {
  it("groups newest-first rides under day headings", () => {
    const now = new Date("2026-12-02T18:00:00");
    const sections = groupTripsByDay(
      [
        ride({ created_at: "2026-12-02T09:00:00" }),
        ride({ created_at: "2026-12-02T07:00:00" }),
        ride({ created_at: "2026-12-01T20:00:00" }),
      ],
      now,
    );
    expect(sections.map((section) => [section.title, section.data.length])).toEqual([
      ["Today", 2],
      ["Yesterday", 1],
    ]);
  });
});
