import { cleanPickupNote, tidyPickupNote } from "@/lib/server/pickup-note";

describe("pickup notes", () => {
  it("keeps one tidy line without phone numbers or links", () => {
    expect(cleanPickupNote("  By the blue gate\nopposite Melcom.  Call 024 123 4567 ")).toBe(
      "By the blue gate opposite Melcom. Call",
    );
    expect(cleanPickupNote("see https://example.com now")).toBe("see now");
  });

  it("ignores empty or missing notes", () => {
    expect(cleanPickupNote("  ")).toBeNull();
    expect(cleanPickupNote(42)).toBeNull();
  });

  it("caps the length", () => {
    expect(cleanPickupNote("a".repeat(400))?.length).toBe(160);
  });

  it("uses the plain note when AI isn't set up", async () => {
    delete process.env.AI_API_KEY;
    await expect(tidyPickupNote("wearing a red shirt")).resolves.toBe("wearing a red shirt");
  });
});
