import { fareSnapshot, rankDrivers } from "@/lib/ride-recommendations";

import type { MarkerData } from "@/types/type";

const driver = (id: number, price: string, time: number, rating: number): MarkerData => ({
  id,
  latitude: 0,
  longitude: 0,
  title: `Driver ${id}`,
  profile_image_url: "",
  car_image_url: "",
  car_seats: 4,
  first_name: "Driver",
  last_name: `${id}`,
  rating,
  price,
  time,
});

describe("ride recommendations", () => {
  it("ranks current quotes by fare, ETA and rating", () => {
    const top = driver(1, "10", 10, 4.9);
    const other = driver(2, "25", 18, 4.6);
    expect(rankDrivers([other, top])[0].id).toBe(1);
  });

  it("summarizes current fare and pickup time quotes", () => {
    expect(fareSnapshot([driver(1, "10", 12, 4.7), driver(2, "20", 7, 4.8)])).toEqual({
      lowest: 10,
      average: 15,
      fastestMinutes: 7,
    });
  });
});
