/** Extra stops on a trip, between the pickup and the final drop-off. */

export type Stop = { address: string; latitude: number; longitude: number };

/** Riders can add up to this many stops before the drop-off. */
export const MAX_STOPS = 3;

const validCoordinate = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit;

/** Keeps the valid stops from the app or the database, at most MAX_STOPS. */
export function cleanStops(value: unknown): Stop[] {
  if (!Array.isArray(value)) return [];
  const stops: Stop[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const latitude = typeof raw.latitude === "string" ? Number(raw.latitude) : raw.latitude;
    const longitude = typeof raw.longitude === "string" ? Number(raw.longitude) : raw.longitude;
    const address = typeof raw.address === "string" ? raw.address.trim().slice(0, 255) : "";
    if (!address || !validCoordinate(latitude, 90) || !validCoordinate(longitude, 180)) continue;
    stops.push({ address, latitude, longitude });
    if (stops.length >= MAX_STOPS) break;
  }
  return stops;
}

type Point = { latitude: number; longitude: number };

/**
 * Where the driver heads next during the trip: the next unfinished stop, or the
 * drop-off once every stop is done.
 */
export function nextTarget(
  stops: Stop[],
  currentStop: number,
  destination: Point & { address: string },
): { point: Point; address: string; stopNumber: number | null } {
  const index = Math.max(0, Math.floor(currentStop) || 0);
  const stop = stops[index];
  if (stop)
    return {
      point: { latitude: stop.latitude, longitude: stop.longitude },
      address: stop.address,
      stopNumber: index + 1,
    };
  return {
    point: { latitude: destination.latitude, longitude: destination.longitude },
    address: destination.address,
    stopNumber: null,
  };
}

/** "lat,lng|lat,lng|…" for the routing service: pickup, each stop, then drop-off. */
export function routeWaypoints(origin: Point, stops: Stop[], destination: Point) {
  return [origin, ...stops, destination]
    .map((point) => `${point.latitude},${point.longitude}`)
    .join("|");
}
