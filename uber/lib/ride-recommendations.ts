import type { MarkerData } from "@/types/type";
function asNumber(value: string | number | undefined): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : Number.POSITIVE_INFINITY;
}

export function rankDrivers(drivers: MarkerData[]): MarkerData[] {
  if (drivers.length < 2) return [...drivers];
  const prices = drivers.map((driver) => asNumber(driver.price));
  const times = drivers.map((driver) => asNumber(driver.time));
  const ratings = drivers.map((driver) => (Number.isFinite(driver.rating) ? driver.rating : 0));
  const range = (items: number[]) => ({ min: Math.min(...items), max: Math.max(...items) });
  const priceRange = range(prices);
  const timeRange = range(times);
  const ratingRange = range(ratings);
  const normalized = (value: number, min: number, max: number) =>
    max === min ? 0 : (value - min) / (max - min);

  return drivers
    .map((driver) => {
      const price = asNumber(driver.price);
      const time = asNumber(driver.time);
      const rating = Number.isFinite(driver.rating) ? driver.rating : 0;
      const priceScore = Number.isFinite(price)
        ? 1 - normalized(price, priceRange.min, priceRange.max)
        : 0;
      const timeScore = Number.isFinite(time)
        ? 1 - normalized(time, timeRange.min, timeRange.max)
        : 0;
      const ratingScore = normalized(rating, ratingRange.min, ratingRange.max);
      return { driver, score: priceScore * 0.42 + timeScore * 0.38 + ratingScore * 0.2 };
    })
    .sort((left, right) => right.score - left.score)
    .map(({ driver }) => driver);
}

export function fareSnapshot(drivers: MarkerData[]): {
  lowest: number | null;
  average: number | null;
  fastestMinutes: number | null;
} {
  const prices = drivers.map((driver) => asNumber(driver.price)).filter(Number.isFinite);
  const times = drivers.map((driver) => asNumber(driver.time)).filter(Number.isFinite);
  return {
    lowest: prices.length ? Math.min(...prices) : null,
    average: prices.length
      ? prices.reduce((total, value) => total + value, 0) / prices.length
      : null,
    fastestMinutes: times.length ? Math.min(...times) : null,
  };
}
