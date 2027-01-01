import {
  EMERGENCY_REPLY,
  answerTripQuestion,
  isDangerous,
  triageReport,
} from "@/lib/server/trip-help";

describe("trip help", () => {
  it("answers danger with the emergency number, without AI", async () => {
    expect(isDangerous("the driver has a knife")).toBe(true);
    await expect(
      answerTripQuestion("I feel unsafe", {
        status: "in_progress",
        pickup: "A",
        dropoff: "B",
        role: "rider",
      }),
    ).resolves.toBe(EMERGENCY_REPLY);
  });

  it("returns null when AI is off, so the app can fall back", async () => {
    delete process.env.AI_API_KEY;
    await expect(
      answerTripQuestion("how long?", {
        status: "accepted",
        pickup: "A",
        dropoff: "B",
        role: "rider",
      }),
    ).resolves.toBeNull();
  });

  it("always marks safety reports urgent", async () => {
    delete process.env.AI_API_KEY;
    await expect(triageReport("safety", "Driver was shouting at me")).resolves.toMatchObject({
      urgency: "high",
    });
    await expect(triageReport("app", "Add dark mode")).resolves.toMatchObject({ urgency: "low" });
  });
});
