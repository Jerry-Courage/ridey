import {
  parseAutocomplete,
  parseDetails,
  validPlaceId,
  validSessionToken,
} from "@/lib/server/google-places";

describe("Google place search", () => {
  it("turns suggestions into a title and area", () => {
    const places = parseAutocomplete({
      suggestions: [
        {
          placePrediction: {
            placeId: "ChIJabc123xyz",
            text: { text: "KNUST Library, Kumasi, Ghana" },
            structuredFormat: {
              mainText: { text: "KNUST Library" },
              secondaryText: { text: "Kumasi, Ghana" },
            },
          },
        },
        { placePrediction: { placeId: "", text: { text: "Broken" } } },
      ],
    });
    expect(places).toEqual([
      {
        placeId: "ChIJabc123xyz",
        title: "KNUST Library",
        subtitle: "Kumasi, Ghana",
        address: "KNUST Library, Kumasi, Ghana",
      },
    ]);
  });

  it("reads coordinates and drops the repeated name from the area", () => {
    expect(
      parseDetails({
        id: "ChIJabc123xyz",
        displayName: { text: "Kejetia Market" },
        shortFormattedAddress: "Kejetia Market, Kejetia, Kumasi",
        location: { latitude: 6.6966, longitude: -1.6244 },
      }),
    ).toEqual({
      placeId: "ChIJabc123xyz",
      latitude: 6.6966,
      longitude: -1.6244,
      title: "Kejetia Market",
      subtitle: "Kejetia, Kumasi",
      address: "Kejetia Market, Kejetia, Kumasi",
    });
    expect(parseDetails({ id: "x", location: {} })).toBeNull();
  });

  it("only accepts safe place ids and session tokens", () => {
    expect(validPlaceId("ChIJabc123xyz")).toBe(true);
    expect(validPlaceId("../../secrets")).toBe(false);
    expect(validSessionToken("a1b2c3d4-e5f6")).toBe(true);
    expect(validSessionToken("short")).toBe(false);
  });
});
