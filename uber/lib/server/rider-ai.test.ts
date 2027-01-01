import { fareBreakdown, plainFareAnswer } from "@/lib/fare-breakdown";
import { parseNearby } from "@/lib/server/google-places";
import { plainLostMessage, readListenResult, validAudio } from "@/lib/server/rider-ai";

jest.mock("@/lib/server/ai", () => ({
  aiJson: jest.fn(async () => null),
  audioSupported: (mimeType: string) => mimeType === "audio/mp4",
}));

const rule = {
  baseFare: 5,
  perKilometer: 2,
  perMinute: 0.5,
  minimumFare: 10,
  kekeMultiplier: 0.8,
  bikeMultiplier: 0.6,
  rushHourMultiplier: 1.2,
};

describe("fareBreakdown", () => {
  it("lists each part and always adds up to what was charged", () => {
    const { lines, facts } = fareBreakdown(
      {
        vehicle: "keke",
        rush: true,
        surge: 1.3,
        booking_fee: 1,
        rule,
        distance_m: 8000,
        duration_seconds: 1200,
      },
      32.5,
      "GHS",
    );
    const total = lines.reduce((sum, line) => sum + line.amount, 0);
    expect(Math.round(total * 100) / 100).toBe(32.5);
    expect(lines.map((line) => line.label.split(",")[0])).toEqual([
      "Base fare",
      "Distance",
      "Time",
      "Keke price",
      "Peak hours",
      "Busy time",
      "Booking fee",
      "Rounding",
    ]);
    expect(facts.join(" ")).toMatch(/peak hours/);
  });

  it("tops short trips up to the minimum fare", () => {
    const { lines } = fareBreakdown(
      { vehicle: "car", rule, distance_m: 1000, duration_seconds: 120 },
      10,
      "GHS",
    );
    expect(lines.some((line) => line.label.startsWith("Topped up"))).toBe(true);
  });

  it("falls back to one line for older rides", () => {
    expect(fareBreakdown(null, 20, "GHS").lines).toEqual([{ label: "Trip fare", amount: 20 }]);
    expect(plainFareAnswer([{ label: "Trip fare", amount: 20 }], [], 20, "GHS")).toMatch(
      /fixed when you booked/,
    );
  });
});

describe("rider voice", () => {
  it("accepts only real audio clips", () => {
    expect(validAudio("A".repeat(300), "audio/mp4")).toBeTruthy();
    expect(validAudio("A".repeat(300), "audio/ogg")).toBeNull();
    expect(validAudio("short", "audio/mp4")).toBeNull();
    expect(validAudio("<script>".repeat(50), "audio/mp4")).toBeNull();
  });

  it("cleans what the model heard", () => {
    expect(
      readListenResult({
        transcript: " Me pɛ sɛ mekɔ  Kejetia ",
        english: "Take me to Kejetia",
        language: "twi",
      }),
    ).toEqual({
      transcript: "Me pɛ sɛ mekɔ Kejetia",
      english: "Take me to Kejetia",
      language: "twi",
    });
    expect(readListenResult({ english: 5, language: "klingon" })).toEqual({
      transcript: "",
      english: "",
      language: "english",
    });
    expect(readListenResult(null)).toBeNull();
  });
});

describe("lost items and landmarks", () => {
  it("writes a plain note when AI is off", () => {
    expect(plainLostMessage("black backpack", "Kwame", "from Adum to KNUST")).toBe(
      "Hi Kwame, I think I left something in your vehicle on our trip from Adum to KNUST: black backpack. Could you please check? Thank you!",
    );
  });

  it("reads nearby landmarks", () => {
    expect(
      parseNearby({
        places: [
          {
            displayName: { text: "Shell" },
            location: { latitude: 6.67, longitude: -1.56 },
            primaryTypeDisplayName: { text: "Gas station" },
          },
          { displayName: { text: "" }, location: { latitude: 1, longitude: 1 } },
        ],
      }),
    ).toEqual([{ name: "Shell", latitude: 6.67, longitude: -1.56, kind: "Gas station" }]);
  });
});
