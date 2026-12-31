import { cleanRating, summarizeRatings, tagsForStars } from "@/lib/ratings";

describe("cleanRating", () => {
  it("accepts whole stars with matching tags and a tidy comment", () => {
    expect(
      cleanRating({
        stars: 5,
        tags: ["Friendly", "Friendly", "Rude", "Made up"],
        comment: "  Great\n\ntrip ",
      }),
    ).toEqual({ stars: 5, tags: ["Friendly"], comment: "Great trip" });
  });

  it("keeps only problem tags for low ratings", () => {
    expect(cleanRating({ stars: 2, tags: ["Friendly", "Late pickup"] })?.tags).toEqual([
      "Late pickup",
    ]);
  });

  it("rejects missing, fractional or out-of-range stars", () => {
    expect(cleanRating(null)).toBeNull();
    expect(cleanRating({ stars: 0 })).toBeNull();
    expect(cleanRating({ stars: 6 })).toBeNull();
    expect(cleanRating({ stars: 4.5 })).toBeNull();
    expect(cleanRating({ stars: "five" })).toBeNull();
  });

  it("caps long comments", () => {
    expect(cleanRating({ stars: 4, comment: "a".repeat(500) })?.comment).toHaveLength(300);
  });
});

describe("tagsForStars", () => {
  it("offers praise for 4+ stars and issues below", () => {
    expect(tagsForStars(4)).toContain("Friendly");
    expect(tagsForStars(3)).toContain("Late pickup");
  });
});

describe("summarizeRatings", () => {
  it("averages, counts each star and ranks compliments", () => {
    const summary = summarizeRatings([
      { stars: 5, tags: ["Friendly", "On time"] },
      { stars: 4, tags: ["Friendly"] },
      { stars: 2, tags: ["Late pickup"] },
    ]);
    expect(summary.average).toBe(3.67);
    expect(summary.count).toBe(3);
    expect(summary.breakdown).toEqual([0, 1, 0, 1, 1]);
    expect(summary.praise).toEqual([
      { tag: "Friendly", count: 2 },
      { tag: "On time", count: 1 },
    ]);
  });

  it("returns no average when there are no ratings", () => {
    expect(summarizeRatings([])).toEqual({
      average: null,
      count: 0,
      breakdown: [0, 0, 0, 0, 0],
      praise: [],
    });
  });
});
