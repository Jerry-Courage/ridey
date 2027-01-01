import type { Ride } from "@/types/type";

export type TripTone = "brand" | "success" | "warning" | "danger" | "neutral";
export type TripFilter = "all" | "completed" | "to_settle" | "cancelled";

export const TRIP_FILTERS: { id: TripFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "completed", label: "Completed" },
  { id: "to_settle", label: "To settle" },
  { id: "cancelled", label: "Cancelled" },
];

const ACTIVE = ["requested", "searching", "accepted", "driver_arriving", "in_progress"];
const SETTLED = ["driver_confirmed", "not_applicable"];

export const isActiveTrip = (ride: Ride) => ACTIVE.includes(String(ride.status));
export const needsSettlement = (ride: Ride) =>
  ride.status === "completed" && !SETTLED.includes(String(ride.settlement_status ?? "pending"));

export function tripStatus(ride: Ride): { label: string; tone: TripTone } {
  const status = String(ride.status ?? "searching");
  if (status === "completed") {
    const settlement = String(ride.settlement_status ?? "pending");
    if (SETTLED.includes(settlement)) return { label: "Completed", tone: "success" };
    if (settlement === "disputed") return { label: "Disputed", tone: "danger" };
    if (settlement === "rider_reported") return { label: "Awaiting driver", tone: "warning" };
    return { label: "Settle payment", tone: "warning" };
  }
  if (status === "scheduled") return { label: "Booked", tone: "brand" };
  if (status === "cancelled") return { label: "Cancelled", tone: "neutral" };
  if (status === "expired") return { label: "No driver found", tone: "neutral" };
  if (status === "in_progress") return { label: "On the way", tone: "brand" };
  if (status === "accepted" || status === "driver_arriving")
    return { label: "Driver coming", tone: "brand" };
  return { label: "Finding driver", tone: "brand" };
}

export function matchesTripFilter(ride: Ride, filter: TripFilter) {
  switch (filter) {
    case "completed":
      return ride.status === "completed" && !needsSettlement(ride);
    case "to_settle":
      return needsSettlement(ride);
    case "cancelled":
      return ride.status === "cancelled" || ride.status === "expired";
    default:
      return true;
  }
}

const DAY_MS = 86_400_000;
const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export function dayLabel(value: string, now = new Date()) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Earlier";
  const diff = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return date.toLocaleDateString(undefined, { weekday: "long" });
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

/** Groups rides (already newest first) into day sections for a SectionList. */
export function groupTripsByDay(rides: Ride[], now = new Date()) {
  const sections: { title: string; data: Ride[] }[] = [];
  for (const ride of rides) {
    const title = dayLabel(ride.created_at, now);
    const last = sections[sections.length - 1];
    if (last?.title === title) last.data.push(ride);
    else sections.push({ title, data: [ride] });
  }
  return sections;
}

/** Totals for the rider's own trips; spend uses the most common currency. */
export function tripSummary(rides: Ride[], riderId?: string | null) {
  const own = riderId ? rides.filter((ride) => ride.user_id === riderId) : rides;
  const completed = own.filter((ride) => ride.status === "completed");
  const byCurrency = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const ride of completed) {
    const fare = Number(ride.fare_price);
    if (!Number.isFinite(fare) || !ride.currency_code) continue;
    byCurrency.set(ride.currency_code, (byCurrency.get(ride.currency_code) ?? 0) + fare);
    counts.set(ride.currency_code, (counts.get(ride.currency_code) ?? 0) + 1);
  }
  const currency = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return {
    trips: completed.length,
    toSettle: own.filter(needsSettlement).length,
    spent: currency ? { amount: byCurrency.get(currency) ?? 0, currency } : null,
  };
}

export function timeOfDay(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
