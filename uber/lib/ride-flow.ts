/** Shared trip-state rules for the rider and driver trip screens. */

export type TripStatus =
  | "requested"
  | "scheduled"
  | "searching"
  | "accepted"
  | "driver_arriving"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "expired";

export type SettlementStatus =
  | "pending"
  | "rider_reported"
  | "driver_confirmed"
  | "disputed"
  | "not_applicable";

export type RidePreferencesData = {
  quiet?: boolean;
  temperature?: "cool" | "neutral" | "warm";
  luggageAssist?: boolean;
  petFriendly?: boolean;
  bags?: number;
  vehicleType?: "car" | "bike" | "keke";
  /** The rider's note to help the driver find them. */
  pickupNote?: string;
} | null;

/** Seconds a request stays open for drivers (matches the server). */
export const SEARCH_WINDOW_SECONDS = 300;

export const LIVE_STATUSES: TripStatus[] = [
  "searching",
  "accepted",
  "driver_arriving",
  "in_progress",
];

export const TRIP_STEPS = ["Requested", "Driver assigned", "Pickup", "On trip", "Done"] as const;

/** Index into TRIP_STEPS for the progress bar; -1 for trips that ended early. */
export function tripStep(status: string): number {
  switch (status) {
    case "requested":
    case "searching":
      return 0;
    case "accepted":
      return 1;
    case "driver_arriving":
      return 2;
    case "in_progress":
      return 3;
    case "completed":
      return 4;
    default:
      return -1;
  }
}

export function isLive(status: string) {
  return (LIVE_STATUSES as string[]).includes(status);
}

export function settlementOpen(status: string, settlement: string) {
  return status === "completed" && !["driver_confirmed", "not_applicable"].includes(settlement);
}

/**
 * How often to refresh the trip, in ms, or null to stop. Live trips refresh
 * quickly; a finished trip keeps checking slowly until both sides settle up.
 */
export function pollInterval(status: string, settlement: string): number | null {
  if (isLive(status)) return 4000;
  // A booked ride: check now and then so the screen switches when the search starts.
  if (status === "scheduled") return 30_000;
  if (settlementOpen(status, settlement)) return 8000;
  return null;
}

export function searchSecondsLeft(requestedAt: string | null | undefined, now = Date.now()) {
  const started = requestedAt ? Date.parse(requestedAt) : NaN;
  if (!Number.isFinite(started)) return SEARCH_WINDOW_SECONDS;
  return Math.max(0, SEARCH_WINDOW_SECONDS - Math.floor((now - started) / 1000));
}

export function formatCountdown(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function riderHeadline(status: string): { title: string; body: string } {
  switch (status) {
    case "scheduled":
      return {
        title: "Ride booked",
        body: "We'll start finding your driver a couple of minutes before your time.",
      };
    case "requested":
    case "searching":
      return {
        title: "Finding your driver",
        body: "Nearby drivers can see your request now.",
      };
    case "accepted":
      return { title: "Driver on the way", body: "Head to your pickup point." };
    case "driver_arriving":
      return { title: "Your driver is here", body: "Meet them at the pickup point." };
    case "in_progress":
      return { title: "On your way", body: "Enjoy the ride." };
    case "completed":
      return { title: "You've arrived", body: "Pay your driver in cash or mobile money." };
    case "cancelled":
      return { title: "Ride cancelled", body: "Nothing was charged." };
    case "expired":
      return {
        title: "No driver available",
        body: "No one accepted in time, so nothing was booked or charged.",
      };
    default:
      return { title: "Your ride", body: "" };
  }
}

export function driverHeadline(status: string): { title: string; body: string } {
  switch (status) {
    case "accepted":
      return { title: "Head to pickup", body: "The rider is waiting at the pickup point." };
    case "driver_arriving":
      return { title: "Waiting for rider", body: "Start the trip once they're in." };
    case "in_progress":
      return { title: "Trip in progress", body: "Drive to the drop-off point." };
    case "completed":
      return { title: "Trip complete", body: "Collect the fare in cash or mobile money." };
    case "cancelled":
      return { title: "Rider cancelled", body: "You're back online for new requests." };
    case "searching":
      return { title: "Ride handed back", body: "Another driver will pick this one up." };
    default:
      return { title: "Trip", body: "" };
  }
}

/** The single next step a driver can take, as [button label, next status]. */
export function driverNextAction(status: string): { label: string; next: TripStatus } | null {
  switch (status) {
    case "accepted":
      return { label: "I've arrived", next: "driver_arriving" };
    case "driver_arriving":
      return { label: "Start trip", next: "in_progress" };
    case "in_progress":
      return { label: "Complete trip", next: "completed" };
    default:
      return null;
  }
}

/** Short labels for what the rider asked for, shown to the driver and on the trip card. */
export function preferenceLabels(preferences: RidePreferencesData): string[] {
  if (!preferences) return [];
  const bags = Math.max(0, Math.floor(Number(preferences.bags) || 0));
  return [
    preferences.quiet ? "Quiet ride" : null,
    bags > 0
      ? `${bags} ${bags === 1 ? "bag" : "bags"}`
      : preferences.luggageAssist
        ? "Luggage"
        : null,
    preferences.petFriendly ? "Pet" : null,
    preferences.temperature === "cool"
      ? "Cool cabin"
      : preferences.temperature === "warm"
        ? "Warm cabin"
        : null,
  ].filter((label): label is string => !!label);
}

export function settlementLabel(settlement: string, method?: string | null) {
  const via = method === "mobile_money" ? "MoMo" : method === "cash" ? "cash" : null;
  switch (settlement) {
    case "driver_confirmed":
      return via ? `Paid by ${via}` : "Paid";
    case "rider_reported":
      return "Awaiting driver";
    case "disputed":
      return "Disputed";
    case "pending":
      return "Not paid yet";
    default:
      return "";
  }
}
