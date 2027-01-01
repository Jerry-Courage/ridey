/**
 * How a finished trip's fare was worked out, line by line, from the rates
 * saved with the ride. The lines always add up to what the rider was charged.
 */

import { formatDistance, formatDuration, formatMoney } from "@/lib/copilot";

export type FareLine = { label: string; amount: number };

type StoredRule = {
  baseFare?: number;
  perKilometer?: number;
  perMinute?: number;
  minimumFare?: number;
  kekeMultiplier?: number;
  bikeMultiplier?: number;
  rushHourMultiplier?: number;
  currencyCode?: string;
};

/** What the ride saved about its price (see ridePricing on the server). */
export type StoredPricing = {
  vehicle?: string;
  rush?: boolean;
  surge?: number | Record<string, number>;
  booking_fee?: number;
  rule?: StoredRule;
  distance_m?: number;
  duration_seconds?: number;
} | null;

const money = (value: number) => Math.round(value * 100) / 100;

export function fareBreakdown(
  pricing: StoredPricing,
  charged: number,
  currency: string,
): { lines: FareLine[]; facts: string[] } {
  const facts: string[] = [];
  const rule = pricing?.rule;
  const distance = Number(pricing?.distance_m);
  const duration = Number(pricing?.duration_seconds);
  if (
    !rule ||
    !Number.isFinite(distance) ||
    !Number.isFinite(duration) ||
    !Number.isFinite(Number(rule.baseFare))
  )
    return { lines: [{ label: "Trip fare", amount: charged }], facts };

  const vehicle =
    pricing?.vehicle === "keke" || pricing?.vehicle === "bike" ? pricing.vehicle : "car";
  const surgeValue =
    typeof pricing?.surge === "number"
      ? pricing.surge
      : Number((pricing?.surge as Record<string, number> | undefined)?.[vehicle] ?? 1);
  const surge = Number.isFinite(surgeValue) && surgeValue > 1 ? surgeValue : 1;
  const km = distance / 1000;
  const minutes = duration / 60;
  const lines: FareLine[] = [];
  const base = Number(rule.baseFare) || 0;
  const distancePart = km * (Number(rule.perKilometer) || 0);
  const timePart = minutes * (Number(rule.perMinute) || 0);
  lines.push({ label: "Base fare", amount: money(base) });
  lines.push({
    label: `Distance, ${formatDistance(distance)} × ${formatMoney(Number(rule.perKilometer) || 0, currency)}/km`,
    amount: money(distancePart),
  });
  lines.push({
    label: `Time, ${formatDuration(duration)} × ${formatMoney(Number(rule.perMinute) || 0, currency)}/min`,
    amount: money(timePart),
  });
  let running = base + distancePart + timePart;
  const minimum = Number(rule.minimumFare) || 0;
  if (running < minimum) {
    lines.push({ label: "Topped up to the minimum fare", amount: money(minimum - running) });
    facts.push(`Short trips cost at least ${formatMoney(minimum, currency)} before other charges.`);
    running = minimum;
  }
  const share =
    vehicle === "keke"
      ? Number(rule.kekeMultiplier) || 1
      : vehicle === "bike"
        ? Number(rule.bikeMultiplier) || 1
        : 1;
  if (share !== 1) {
    const next = running * share;
    lines.push({
      label: `${vehicle === "keke" ? "Keke" : "Bike"} price, ${Math.round(share * 100)}% of a car`,
      amount: money(next - running),
    });
    running = next;
  }
  const rushMultiplier = pricing?.rush ? Number(rule.rushHourMultiplier) || 1 : 1;
  if (rushMultiplier > 1) {
    const next = running * rushMultiplier;
    lines.push({
      label: `Peak hours, ×${rushMultiplier.toFixed(1)}`,
      amount: money(next - running),
    });
    facts.push("You booked during weekday peak hours.");
    running = next;
  }
  if (surge > 1) {
    const next = running * surge;
    lines.push({ label: `Busy time, ×${surge.toFixed(1)}`, amount: money(next - running) });
    facts.push("More riders than drivers were nearby when you booked.");
    running = next;
  }
  const fee = Number(pricing?.booking_fee) || 0;
  if (fee > 0) {
    lines.push({ label: "Booking fee", amount: money(fee) });
    running += fee;
  }
  const rounding = money(charged - running);
  if (Math.abs(rounding) >= 0.01) lines.push({ label: "Rounding", amount: rounding });
  return { lines, facts };
}

/** Plain explanation without AI. */
export function plainFareAnswer(
  lines: FareLine[],
  facts: string[],
  charged: number,
  currency: string,
) {
  const parts = [
    `You paid ${formatMoney(charged, currency)}. The price was fixed when you booked, so traffic on the day didn't change it.`,
  ];
  const biggest = [...lines].sort((a, b) => b.amount - a.amount)[0];
  if (lines.length > 1 && biggest)
    parts.push(`The biggest part was ${biggest.label.split(",")[0].toLowerCase()}.`);
  parts.push(...facts);
  return parts.join(" ");
}
