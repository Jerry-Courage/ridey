/**
 * Safety check-ins during a rider's trip. Watches the car's position and asks
 * "Everything okay?" when the car stops for a long time, heads away from the
 * drop-off, or the trip runs far longer than expected.
 */

import { metersBetween } from "@/lib/motion";

type Point = { latitude: number; longitude: number };

export type PositionSample = Point & { at: number };

export type CheckInReason = "stopped" | "off_route" | "long_trip";

/** The car hasn't moved more than this … */
export const STOP_RADIUS_M = 60;
/** … for this long. */
export const STOP_MINUTES = 5;
/** The car is this much further from the drop-off than its closest point so far. */
export const AWAY_METERS = 1500;
/** Trip time that counts as far too long: expected × this, and at least expected + 20 min. */
export const LONG_TRIP_FACTOR = 1.8;
/** A rider who doesn't answer within this long gets an urgent report sent for them. */
export const NO_REPLY_SECONDS = 120;
/** After "I'm fine", don't ask again for this long. */
export const QUIET_AFTER_OK_MINUTES = 10;
/** Close to the drop-off, stopping is normal. */
const NEAR_DROPOFF_M = 400;

export const CHECK_IN_TEXT: Record<CheckInReason, { title: string; body: string }> = {
  stopped: {
    title: "Everything okay?",
    body: "Your car hasn't moved for a few minutes.",
  },
  off_route: {
    title: "Everything okay?",
    body: "Your car seems to be heading away from your drop-off.",
  },
  long_trip: {
    title: "Everything okay?",
    body: "This trip is taking much longer than expected.",
  },
};

/**
 * Why to check in now, or null. Samples are the car's recent positions,
 * oldest first; `expectedMinutes` is the quoted trip time.
 */
export function checkInReason({
  samples,
  destination,
  startedAt,
  expectedMinutes,
  now = Date.now(),
}: {
  samples: PositionSample[];
  destination: Point;
  startedAt: number | null;
  expectedMinutes: number | null;
  now?: number;
}): CheckInReason | null {
  const latest = samples[samples.length - 1];
  if (!latest) return null;
  const toDropoff = metersBetween(latest, destination);
  if (toDropoff < NEAR_DROPOFF_M) return null;

  // Stopped: every sample in the last STOP_MINUTES is close to the latest one,
  // and the samples really do cover that long.
  const windowStart = now - STOP_MINUTES * 60_000;
  const recent = samples.filter((sample) => sample.at >= windowStart);
  const covers = samples.some((sample) => sample.at <= windowStart + 30_000);
  if (
    covers &&
    recent.length >= 3 &&
    recent.every((sample) => metersBetween(sample, latest) <= STOP_RADIUS_M)
  )
    return "stopped";

  const closest = Math.min(...samples.map((sample) => metersBetween(sample, destination)));
  if (toDropoff - closest >= AWAY_METERS) return "off_route";

  if (startedAt && expectedMinutes && expectedMinutes > 0) {
    const elapsed = (now - startedAt) / 60_000;
    const limit = Math.max(expectedMinutes * LONG_TRIP_FACTOR, expectedMinutes + 20);
    if (elapsed > limit) return "long_trip";
  }
  return null;
}

/** Keeps the last 15 minutes of positions, adding the newest when it's a new reading. */
export function addSample(samples: PositionSample[], next: PositionSample): PositionSample[] {
  const last = samples[samples.length - 1];
  if (last && next.at - last.at < 10_000) return samples;
  return [...samples, next].filter((sample) => sample.at >= next.at - 15 * 60_000);
}
