/** Plain maths behind the driver earnings coach and the "where to wait" map. */

export type TripRow = {
  fare: number;
  currency: string;
  meters: number;
  at: Date;
  /** Short pickup area, e.g. "Adum". */
  area: string;
};

export type Period = {
  trips: number;
  earnings: number;
  km: number;
  perTrip: number;
  perKm: number;
};

export type DriverInsights = {
  currency: string;
  thisWeek: Period;
  lastWeek: Period;
  /** Busiest-paying times over the last four weeks, e.g. Friday 15:00–18:00. */
  bestWindows: { day: string; hours: string; earnings: number; trips: number }[];
  topAreas: { area: string; trips: number }[];
};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEK_MS = 7 * 24 * 3600 * 1000;
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Weekday (0 = Sunday) and hour of a moment in a time zone. */
export function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    parts.find((part) => part.type === "weekday")?.value ?? "",
  );
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0) % 24;
  return { weekday: Math.max(0, weekday), hour };
}

function period(trips: TripRow[]): Period {
  const earnings = trips.reduce((sum, trip) => sum + trip.fare, 0);
  const km = trips.reduce((sum, trip) => sum + trip.meters, 0) / 1000;
  return {
    trips: trips.length,
    earnings: round2(earnings),
    km: round2(km),
    perTrip: trips.length ? round2(earnings / trips.length) : 0,
    perKm: km > 0 ? round2(earnings / km) : 0,
  };
}

/** Totals for this week and last, plus the best times and places from the last four weeks. */
export function summarizeTrips(
  trips: TripRow[],
  now = new Date(),
  timeZone = "Africa/Accra",
): DriverInsights {
  const since = (weeks: number) => now.getTime() - weeks * WEEK_MS;
  const thisWeek = trips.filter((trip) => trip.at.getTime() >= since(1));
  const lastWeek = trips.filter(
    (trip) => trip.at.getTime() >= since(2) && trip.at.getTime() < since(1),
  );
  const month = trips.filter((trip) => trip.at.getTime() >= since(4));

  const windows = new Map<
    string,
    { day: number; block: number; earnings: number; trips: number }
  >();
  for (const trip of month) {
    const { weekday, hour } = localParts(trip.at, timeZone);
    const block = Math.floor(hour / 3);
    const key = `${weekday}-${block}`;
    const entry = windows.get(key) ?? { day: weekday, block, earnings: 0, trips: 0 };
    entry.earnings += trip.fare;
    entry.trips += 1;
    windows.set(key, entry);
  }
  const pad = (hour: number) => `${String(hour % 24).padStart(2, "0")}:00`;
  const bestWindows = [...windows.values()]
    .filter((window) => window.trips >= 2)
    .sort((a, b) => b.earnings - a.earnings)
    .slice(0, 2)
    .map((window) => ({
      day: DAYS[window.day],
      hours: `${pad(window.block * 3)}–${pad(window.block * 3 + 3)}`,
      earnings: round2(window.earnings),
      trips: window.trips,
    }));

  const areas = new Map<string, number>();
  for (const trip of month) if (trip.area) areas.set(trip.area, (areas.get(trip.area) ?? 0) + 1);
  const topAreas = [...areas.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([area, count]) => ({ area, trips: count }));

  return {
    currency: trips[0]?.currency ?? "GHS",
    thisWeek: period(thisWeek),
    lastWeek: period(lastWeek),
    bestWindows,
    topAreas,
  };
}

const money = (amount: number, currency: string) =>
  `${currency === "GHS" ? "GH₵" : currency} ${amount.toFixed(2)}`;

/** The coach without AI: the same facts in plain sentences. */
export function fallbackCoach(insights: DriverInsights) {
  const { thisWeek, lastWeek, currency } = insights;
  const change =
    lastWeek.earnings > 0
      ? Math.round(((thisWeek.earnings - lastWeek.earnings) / lastWeek.earnings) * 100)
      : null;
  const headline = thisWeek.trips
    ? `You earned ${money(thisWeek.earnings, currency)} from ${thisWeek.trips} ${thisWeek.trips === 1 ? "trip" : "trips"} this week${
        change === null
          ? ""
          : change >= 0
            ? `, up ${change}% on last week`
            : `, down ${-change}% on last week`
      }.`
    : "No completed trips this week yet.";
  const tips: string[] = [];
  const best = insights.bestWindows[0];
  if (best)
    tips.push(
      `Your best-paying time lately is ${best.day} ${best.hours} (${money(best.earnings, currency)} from ${best.trips} trips). Try to be online then.`,
    );
  const area = insights.topAreas[0];
  if (area)
    tips.push(`Most of your pickups are around ${area.area} (${area.trips} trips this month).`);
  if (thisWeek.perKm > 0)
    tips.push(
      `You're averaging ${money(thisWeek.perKm, currency)} per km and ${money(thisWeek.perTrip, currency)} per trip.`,
    );
  if (!tips.length)
    tips.push(
      "Go online at busy times, like weekday mornings and evenings, to get your first trips.",
    );
  return { headline, tips: tips.slice(0, 3) };
}

export type DemandPoint = { latitude: number; longitude: number; area: string; recent: boolean };

export type Hotspot = {
  latitude: number;
  longitude: number;
  label: string;
  /** Requests in the last hour. */
  recent: number;
  /** Requests at this time of week over the last four weeks. */
  usual: number;
};

/** Groups ride requests into roughly 1 km squares and returns the busiest ones. */
export function hotspotCells(points: DemandPoint[], limit = 5): Hotspot[] {
  const cells = new Map<
    string,
    {
      lat: number;
      lng: number;
      count: number;
      recent: number;
      usual: number;
      areas: Map<string, number>;
    }
  >();
  for (const point of points) {
    if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) continue;
    const key = `${Math.round(point.latitude * 100)},${Math.round(point.longitude * 100)}`;
    const cell = cells.get(key) ?? {
      lat: 0,
      lng: 0,
      count: 0,
      recent: 0,
      usual: 0,
      areas: new Map(),
    };
    cell.lat += point.latitude;
    cell.lng += point.longitude;
    cell.count += 1;
    if (point.recent) cell.recent += 1;
    else cell.usual += 1;
    if (point.area) cell.areas.set(point.area, (cell.areas.get(point.area) ?? 0) + 1);
    cells.set(key, cell);
  }
  return [...cells.values()]
    .map((cell) => ({
      latitude: cell.lat / cell.count,
      longitude: cell.lng / cell.count,
      label: [...cell.areas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Busy area",
      recent: cell.recent,
      usual: cell.usual,
      score: cell.recent * 3 + cell.usual,
    }))
    .filter((cell) => cell.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score: _score, ...cell }) => cell);
}

/** One line for the map, e.g. "Busiest near you: Adum (4 requests in the last hour)". */
export function hotspotTip(hotspots: Hotspot[]) {
  const top = hotspots[0];
  if (!top) return "It's quiet nearby. Requests will show up here as they come in.";
  if (top.recent > 0)
    return `Busiest near you: ${top.label} (${top.recent} ${top.recent === 1 ? "request" : "requests"} in the last hour).`;
  return `${top.label} is usually busy at this time.`;
}
