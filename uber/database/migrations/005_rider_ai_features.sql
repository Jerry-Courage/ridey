-- Rider features: saved places for Copilot, trips with extra stops, booking ahead,
-- repeat rides and the fare details kept on each ride. Safe to run more than once.

-- Places a rider names, e.g. "Home", "Work", "Mum's house".
CREATE TABLE IF NOT EXISTS rider_places (
  id SERIAL PRIMARY KEY,
  clerk_id VARCHAR(100) NOT NULL,
  label VARCHAR(40) NOT NULL,
  address TEXT NOT NULL,
  latitude DECIMAL(9, 6) NOT NULL,
  longitude DECIMAL(9, 6) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS rider_places_label_idx ON rider_places (clerk_id, LOWER(label));

-- Extra stops between pickup and drop-off: [{"address", "latitude", "longitude"}].
ALTER TABLE ride_quotes ADD COLUMN IF NOT EXISTS stops JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE rides
  ADD COLUMN IF NOT EXISTS stops JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- How many stops the driver has finished; equal to the number of stops once heading to drop-off.
  ADD COLUMN IF NOT EXISTS current_stop INTEGER NOT NULL DEFAULT 0,
  -- When a booked-ahead ride should start looking for a driver.
  ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS schedule_id INTEGER,
  -- How the fare was worked out (rush hour, busy-time multiplier, booking fee).
  ADD COLUMN IF NOT EXISTS pricing JSONB;

-- 'scheduled' rides wait for their time; they don't count as the rider's active ride.
ALTER TABLE rides DROP CONSTRAINT IF EXISTS rides_status_check;
ALTER TABLE rides ADD CONSTRAINT rides_status_check
  CHECK (status IN ('requested', 'scheduled', 'searching', 'accepted', 'driver_arriving', 'in_progress', 'completed', 'cancelled', 'expired'));

CREATE INDEX IF NOT EXISTS rides_scheduled_idx ON rides (scheduled_for) WHERE status = 'scheduled';

-- Repeat rides, e.g. every weekday at 07:30. Each trip is booked a little before it's due.
CREATE TABLE IF NOT EXISTS ride_schedules (
  id SERIAL PRIMARY KEY,
  clerk_id VARCHAR(100) NOT NULL,
  origin_address TEXT NOT NULL,
  destination_address TEXT NOT NULL,
  origin_latitude DECIMAL(9, 6) NOT NULL,
  origin_longitude DECIMAL(9, 6) NOT NULL,
  destination_latitude DECIMAL(9, 6) NOT NULL,
  destination_longitude DECIMAL(9, 6) NOT NULL,
  stops JSONB NOT NULL DEFAULT '[]'::jsonb,
  distance_m INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL,
  country_code VARCHAR(2) NOT NULL,
  vehicle_type VARCHAR(10) NOT NULL DEFAULT 'car',
  ride_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Local time of day as HH:MM, in time_zone.
  local_time VARCHAR(5) NOT NULL,
  -- Days of the week, 0 = Sunday … 6 = Saturday.
  days SMALLINT[] NOT NULL,
  time_zone TEXT NOT NULL DEFAULT 'Africa/Accra',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ride_schedules_rider_idx ON ride_schedules (clerk_id) WHERE active;

-- Each repeat trip is booked once, however many times the booking job runs.
CREATE UNIQUE INDEX IF NOT EXISTS rides_schedule_occurrence_idx
  ON rides (schedule_id, scheduled_for) WHERE schedule_id IS NOT NULL;
