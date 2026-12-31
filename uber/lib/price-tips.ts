/**
 * Short money-saving tips for a quote, built only from the real prices:
 * a cheaper vehicle, busy-time pricing and weekday peak pricing.
 */

import { VEHICLE_LABELS, fareFor, formatMoney, type Quote, type VehicleType } from "@/lib/copilot";

export type PriceTip = { kind: "cheaper" | "busy" | "peak"; text: string };

/** Weekday peaks (06:30–09:30 and 16:30–19:30), as the server prices them. */
const PEAKS: [number, number][] = [
  [390, 570],
  [990, 1170],
];

/** When today's peak pricing ends, e.g. "9:30 am"; null outside a peak. */
export function peakEndsAt(now = new Date()) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const peak = PEAKS.find(([start, end]) => minutes >= start && minutes < end);
  if (!peak) return null;
  const hour = Math.floor(peak[1] / 60);
  const minute = peak[1] % 60;
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}

/** Vehicles that can carry this many bags or a pet. */
function fits(vehicle: VehicleType, bags: number, pet: boolean) {
  if (pet || bags > 1) return vehicle === "car";
  if (bags === 1) return vehicle !== "bike";
  return true;
}

export function priceTips(
  quote: Quote,
  vehicle: VehicleType,
  { bags = 0, pet = false, now = new Date() }: { bags?: number; pet?: boolean; now?: Date } = {},
): PriceTip[] {
  const tips: PriceTip[] = [];
  const price = fareFor(quote, vehicle);
  const options = (["keke", "bike", "car"] as VehicleType[]).filter(
    (option) =>
      option !== vehicle &&
      typeof quote.fares?.[option] === "number" &&
      fits(option, bags, pet) &&
      fareFor(quote, option) < price,
  );
  const cheaper = options.sort((a, b) => fareFor(quote, a) - fareFor(quote, b))[0];
  if (cheaper) {
    const saving = price - fareFor(quote, cheaper);
    // Rounding noise isn't worth a tip.
    if (saving >= Math.max(1, price * 0.08))
      tips.push({
        kind: "cheaper",
        text: `A ${VEHICLE_LABELS[cheaper].toLowerCase()} is ${formatMoney(saving, quote.currency)} cheaper for this trip.`,
      });
  }
  const surge = quote.surge?.[vehicle] ?? 1;
  if (surge > 1) {
    const calmer = (["car", "keke", "bike"] as VehicleType[]).find(
      (option) =>
        option !== vehicle &&
        (quote.surge?.[option] ?? 1) <= 1 &&
        typeof quote.fares?.[option] === "number" &&
        fits(option, bags, pet),
    );
    tips.push({
      kind: "busy",
      text: `It's busy for ${VEHICLE_LABELS[vehicle].toLowerCase()}s near you, so prices are ${surge.toFixed(1)}× normal.${
        calmer
          ? ` ${VEHICLE_LABELS[calmer]}s are at normal prices.`
          : " Prices usually drop once more drivers are free."
      }`,
    });
  }
  const ends = quote.rush ? peakEndsAt(now) : null;
  if (ends)
    tips.push({
      kind: "peak",
      text: `Peak-hour pricing is on until about ${ends}. If you can wait, it'll cost less after.`,
    });
  return tips;
}
