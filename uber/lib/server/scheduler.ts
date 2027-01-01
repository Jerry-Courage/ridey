import {
  BOOK_REPEAT_MINUTES_AHEAD,
  START_SEARCH_MINUTES_EARLY,
  occurrencesBetween,
} from "@/lib/schedule";
import { describeError, getSql } from "@/lib/server/db";
import {
  priceTrip,
  pricingRuleFromRow,
  type PricingRule,
  type VehicleType,
} from "@/lib/server/fare-rates";
import { cleanStops } from "@/lib/stops";

type Sql = ReturnType<typeof getSql>;

/** Minutes after its time that a booked ride still starts; later than this it's marked missed. */
const LATE_START_MINUTES = 20;
/** How often one server copy runs the job; it runs when riders or drivers load their rides. */
const EVERY_MS = 20_000;
let lastRun = 0;

const isCode = (error: unknown, ...codes: string[]) =>
  !!error && typeof error === "object" && "code" in error && codes.includes(String(error.code));

/** Fare details kept on each ride, so "Why was I charged this?" can be answered later. */
export function ridePricing(
  rule: PricingRule,
  price: ReturnType<typeof priceTrip>,
  vehicle: VehicleType,
  extra: Record<string, unknown> = {},
) {
  return {
    vehicle,
    rush: price.rush,
    surge: price.surge[vehicle] ?? 1,
    booking_fee: price.bookingFee,
    rule,
    ...extra,
  };
}

/** Books the next trip of each repeat ride that's due within the hour. */
async function bookRepeatTrips(sql: Sql, now: Date) {
  const schedules = await sql`
    SELECT * FROM ride_schedules WHERE active = TRUE ORDER BY id LIMIT 300;
  `;
  if (!schedules.length) return;
  const countries = [...new Set(schedules.map((row) => String(row.country_code)))];
  const rates = await sql`
    SELECT * FROM fare_rates WHERE country_code = ANY(${countries}) AND enabled = TRUE;
  `;
  const rules = new Map(rates.map((row) => [String(row.country_code), pricingRuleFromRow(row)]));
  const until = new Date(now.getTime() + BOOK_REPEAT_MINUTES_AHEAD * 60_000);
  for (const schedule of schedules) {
    const rule = rules.get(String(schedule.country_code));
    if (!rule) continue;
    const days = Array.isArray(schedule.days) ? schedule.days.map(Number) : [];
    const due = occurrencesBetween(
      { local_time: String(schedule.local_time), days, time_zone: String(schedule.time_zone) },
      now,
      until,
    );
    for (const at of due) {
      const vehicle = (
        ["car", "keke", "bike"].includes(String(schedule.vehicle_type))
          ? schedule.vehicle_type
          : "car"
      ) as VehicleType;
      const price = priceTrip({
        distanceMeters: Number(schedule.distance_m),
        durationSeconds: Number(schedule.duration_seconds),
        rule,
        at,
      });
      const pricing = ridePricing(rule, price, vehicle, {
        country_code: schedule.country_code,
        distance_m: Number(schedule.distance_m),
        duration_seconds: Number(schedule.duration_seconds),
      });
      await sql`
        WITH booked AS (
          INSERT INTO rides (
            origin_address, destination_address, origin_latitude, origin_longitude,
            destination_latitude, destination_longitude, ride_time, fare_price, driver_id, user_id,
            status, currency_code, route_distance_m, settlement_status, requested_at,
            ride_preferences, stops, scheduled_for, schedule_id, pricing
          ) VALUES (
            ${schedule.origin_address}, ${schedule.destination_address},
            ${schedule.origin_latitude}, ${schedule.origin_longitude},
            ${schedule.destination_latitude}, ${schedule.destination_longitude},
            ${Math.ceil(Number(schedule.duration_seconds) / 60)}, ${price.fares[vehicle]}, NULL,
            ${schedule.clerk_id}, 'scheduled', ${rule.currencyCode}, ${schedule.distance_m},
            'pending', NOW(), ${JSON.stringify(schedule.ride_preferences ?? {})}::jsonb,
            ${JSON.stringify(cleanStops(schedule.stops))}::jsonb, ${at.toISOString()},
            ${schedule.id}, ${JSON.stringify(pricing)}::jsonb
          )
          ON CONFLICT (schedule_id, scheduled_for) WHERE schedule_id IS NOT NULL DO NOTHING
          RETURNING ride_id
        )
        INSERT INTO ride_events(ride_id, actor_clerk_id, event_type, details)
        SELECT ride_id, 'system', 'repeat_ride_booked', ${JSON.stringify({ scheduleId: schedule.id })}::jsonb
        FROM booked;
      `;
    }
  }
}

/**
 * Booked rides start looking for a driver a couple of minutes before their
 * time, one per rider and only when the rider has no other live ride. Rides
 * that couldn't start within 20 minutes are marked missed (expired).
 */
async function startDueRides(sql: Sql) {
  await sql`
    WITH due AS (
      SELECT DISTINCT ON (r.user_id) r.ride_id
      FROM rides r
      WHERE r.status = 'scheduled'
        AND r.scheduled_for <= NOW() + make_interval(mins => ${START_SEARCH_MINUTES_EARLY}::int)
        AND r.scheduled_for > NOW() - make_interval(mins => ${LATE_START_MINUTES}::int)
        AND NOT EXISTS (
          SELECT 1 FROM rides live WHERE live.user_id = r.user_id
            AND live.status IN ('searching', 'accepted', 'driver_arriving', 'in_progress')
        )
      ORDER BY r.user_id, r.scheduled_for
      LIMIT 100
    ), started AS (
      UPDATE rides r SET status = 'searching', requested_at = NOW()
      FROM due WHERE r.ride_id = due.ride_id AND r.status = 'scheduled'
      RETURNING r.ride_id
    )
    INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
    SELECT ride_id, 'system', 'scheduled_ride_started' FROM started;
  `;
  await sql`
    WITH missed AS (
      UPDATE rides SET status = 'expired', cancellation_reason = 'Booked ride could not start in time'
      WHERE status = 'scheduled'
        AND scheduled_for <= NOW() - make_interval(mins => ${LATE_START_MINUTES}::int)
      RETURNING ride_id
    )
    INSERT INTO ride_events(ride_id, actor_clerk_id, event_type)
    SELECT ride_id, 'system', 'scheduled_ride_missed' FROM missed;
  `;
}

/**
 * Books due repeat trips and starts booked rides. There's no background job
 * runner, so this runs (at most every 20 seconds) when riders load their rides
 * and when online drivers check for requests.
 */
export async function runScheduler(sql: Sql, { force = false } = {}) {
  const now = Date.now();
  if (!force && now - lastRun < EVERY_MS) return;
  lastRun = now;
  try {
    await bookRepeatTrips(sql, new Date(now));
  } catch (error) {
    // 42P01/42703: the database hasn't been updated for booked rides yet.
    if (!isCode(error, "42P01", "42703"))
      console.error("Booking repeat rides failed:", describeError(error));
  }
  try {
    await startDueRides(sql);
  } catch (error) {
    // 23505: a rider's other ride started at the same moment; the next run retries.
    if (!isCode(error, "42P01", "42703", "23505"))
      console.error("Starting booked rides failed:", describeError(error));
  }
}
