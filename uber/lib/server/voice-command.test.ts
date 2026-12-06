import { interpretVoice, validVoiceInput } from "@/lib/server/voice-command";

describe("validVoiceInput", () => {
  const audio = "A".repeat(400);
  beforeEach(() => {
    process.env.AI_API_URL =
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
  });
  afterEach(() => delete process.env.AI_API_URL);

  it("keeps only known actions", () => {
    expect(validVoiceInput(audio, "audio/mp4", ["accept", "hack", "accept"])?.allowed).toEqual([
      "accept",
    ]);
  });

  it("rejects empty, huge or odd input", () => {
    expect(validVoiceInput("abc", "audio/mp4", ["accept"])).toBeNull();
    expect(validVoiceInput(audio, "text/html", ["accept"])).toBeNull();
    expect(validVoiceInput(audio, "audio/mp4", ["hack"])).toBeNull();
    expect(validVoiceInput("<".repeat(400), "audio/mp4", ["accept"])).toBeNull();
  });

  it("takes only wav or mp3 from other providers", () => {
    delete process.env.AI_API_URL;
    expect(validVoiceInput(audio, "audio/mp4", ["accept"])).toBeNull();
    expect(validVoiceInput(audio, "audio/wav", ["accept"])).not.toBeNull();
  });
});

describe("interpretVoice", () => {
  it("passes an allowed action through", () => {
    expect(
      interpretVoice(
        {
          transcript: "accept the second one",
          action: "accept",
          index: 2,
          reply: "Accepting the second request.",
        },
        ["accept", "decline"],
        3,
      ),
    ).toEqual({
      transcript: "accept the second one",
      action: "accept",
      index: 2,
      reply: "Accepting the second request.",
    });
  });

  it("never returns an action the screen didn't allow", () => {
    expect(
      interpretVoice({ transcript: "end trip", action: "complete_trip" }, ["accept"], 1)?.action,
    ).toBe("none");
  });

  it("drops a request number that isn't on screen", () => {
    expect(
      interpretVoice({ transcript: "accept the third", action: "accept", index: 3 }, ["accept"], 1),
    ).toMatchObject({ action: "none", index: null });
  });

  it("returns null when AI gave nothing", () => {
    expect(interpretVoice(null, ["accept"], 1)).toBeNull();
  });
});
