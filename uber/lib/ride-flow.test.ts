import {
  driverNextAction,
  formatCountdown,
  pollInterval,
  preferenceLabels,
  searchSecondsLeft,
  settlementLabel,
  tripStep,
} from "@/lib/ride-flow";

describe("tripStep", () => {
  it("maps each live status to its place in the trip", () => {
    expect(tripStep("searching")).toBe(0);
    expect(tripStep("accepted")).toBe(1);
    expect(tripStep("driver_arriving")).toBe(2);
    expect(tripStep("in_progress")).toBe(3);
    expect(tripStep("completed")).toBe(4);
    expect(tripStep("cancelled")).toBe(-1);
  });
});

describe("pollInterval", () => {
  it("polls live trips quickly and stops once everything is settled", () => {
    expect(pollInterval("accepted", "pending")).toBe(4000);
    expect(pollInterval("completed", "rider_reported")).toBe(8000);
    expect(pollInterval("completed", "driver_confirmed")).toBeNull();
    expect(pollInterval("expired", "pending")).toBeNull();
    expect(pollInterval("cancelled", "pending")).toBeNull();
  });
});

describe("searchSecondsLeft", () => {
  it("counts down the five-minute request window", () => {
    const now = Date.parse("2026-12-02T12:02:00Z");
    expect(searchSecondsLeft("2026-12-02T12:00:00Z", now)).toBe(180);
    expect(searchSecondsLeft("2026-12-02T11:50:00Z", now)).toBe(0);
    expect(formatCountdown(180)).toBe("3:00");
    expect(formatCountdown(65)).toBe("1:05");
  });
});

describe("driverNextAction", () => {
  it("moves the driver through pickup, trip and drop-off", () => {
    expect(driverNextAction("accepted")?.next).toBe("driver_arriving");
    expect(driverNextAction("driver_arriving")?.next).toBe("in_progress");
    expect(driverNextAction("in_progress")?.next).toBe("completed");
    expect(driverNextAction("completed")).toBeNull();
  });
});

describe("preferenceLabels", () => {
  it("summarises what the rider asked for", () => {
    expect(
      preferenceLabels({ quiet: true, bags: 2, petFriendly: true, temperature: "cool" }),
    ).toEqual(["Quiet ride", "2 bags", "Pet", "Cool cabin"]);
    expect(preferenceLabels({ luggageAssist: true, bags: 0 })).toEqual(["Luggage"]);
    expect(preferenceLabels(null)).toEqual([]);
  });
});

describe("settlementLabel", () => {
  it("describes the payment state", () => {
    expect(settlementLabel("driver_confirmed", "mobile_money")).toBe("Paid by MoMo");
    expect(settlementLabel("pending")).toBe("Not paid yet");
  });
});
