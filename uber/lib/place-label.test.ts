import {
  PINNED_TITLE,
  isPlusCode,
  labelPlace,
  mergePlaces,
  placeFromExpoAddress,
  titleCase,
  placeFromGeoapify,
} from "@/lib/place-label";

const at = { latitude: 6.6921, longitude: -1.6244 };

describe("isPlusCode", () => {
  it("spots plus codes with or without a locality", () => {
    expect(isPlusCode("MCHV+5GW")).toBe(true);
    expect(isPlusCode("MCHV+5GW, Kumasi")).toBe(true);
    expect(isPlusCode("Kejetia Market")).toBe(false);
    expect(isPlusCode("")).toBe(false);
  });
});

describe("placeFromExpoAddress", () => {
  it("skips plus codes and uses the street and area instead", () => {
    const place = placeFromExpoAddress(at, {
      name: "MCHV+5GW",
      street: "Prempeh II Street",
      district: "Adum",
      city: "Kumasi",
      region: "Ashanti",
    });
    expect(place.title).toBe("Prempeh II Street");
    expect(place.subtitle).toBe("Adum, Kumasi");
    expect(place.address).toBe("Prempeh II Street, Adum, Kumasi");
  });

  it("falls back to the area when there is no readable name", () => {
    const place = placeFromExpoAddress(at, { name: "MCHV+5GW", city: "Kumasi", region: "Ashanti" });
    expect(place.title).toBe("Kumasi");
    expect(place.subtitle).toBe("Ashanti");
  });

  it("returns a pinned location with coordinates when nothing is known", () => {
    const place = placeFromExpoAddress(at, null);
    expect(place.title).toBe(PINNED_TITLE);
    expect(place.address).toBe("6.69210, -1.62440");
  });
});

describe("mergePlaces", () => {
  const mall = { latitude: 5.6227, longitude: -0.1733, address: "Accra Mall", title: "Accra Mall" };
  it("adds extra results but drops ones at the same spot or with the same name", () => {
    const nearby = {
      latitude: 5.6229,
      longitude: -0.1734,
      address: "Mall gate",
      title: "Mall gate",
    };
    const sameName = { latitude: 5.7, longitude: -0.2, address: "accra mall", title: "accra mall" };
    const other = { latitude: 5.55, longitude: -0.2, address: "Osu", title: "Osu" };
    expect(mergePlaces([mall], [nearby, sameName, other], 5).map((p) => p.title)).toEqual([
      "Accra Mall",
      "Osu",
    ]);
  });

  it("respects the limit", () => {
    const other = { latitude: 5.55, longitude: -0.2, address: "Osu", title: "Osu" };
    expect(mergePlaces([mall], [other], 1)).toHaveLength(1);
  });
});

describe("titleCase", () => {
  it("capitalises each word and tidies spaces", () => {
    expect(titleCase("  knust   senior high ")).toBe("Knust Senior High");
  });
});

describe("placeFromGeoapify", () => {
  it("prefers the place name and drops repeated parts", () => {
    const place = placeFromGeoapify(at, {
      name: "Kejetia Market",
      street: "Kejetia Road",
      suburb: "Kejetia",
      city: "Kumasi",
      state: "Ashanti Region",
    });
    expect(place.title).toBe("Kejetia Market");
    expect(place.subtitle).toBe("Kejetia, Kumasi");
  });

  it("ignores bare house numbers", () => {
    expect(labelPlace(at, ["12", "Ring Road"], ["Accra"]).title).toBe("Ring Road");
  });
});
